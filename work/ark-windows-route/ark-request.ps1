$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false)
$inputReader = [IO.StreamReader]::new([Console]::OpenStandardInput(), $utf8)
$outputWriter = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), $utf8)
$response = $null
try {
    $payload = $inputReader.ReadToEnd() | ConvertFrom-Json
    $uri = [Uri]'https://ark.cn-beijing.volces.com/api/v3/chat/completions'
    $req = [Net.HttpWebRequest]::Create($uri)
    $req.Proxy = [Net.WebRequest]::GetSystemWebProxy()
    $req.AllowAutoRedirect = $false
    $req.AutomaticDecompression = [Net.DecompressionMethods]'GZip, Deflate'
    if ($payload.method -eq 'HEAD') {
        $req.Method = 'HEAD'
    } elseif ($payload.method -eq 'POST') {
        $req.Method = 'POST'
        $req.ContentType = 'application/json; charset=utf-8'
        $req.Headers['Authorization'] = $payload.authorization
        $bytes = $utf8.GetBytes([string]$payload.body)
        $req.ContentLength = $bytes.Length
        $stream = $req.GetRequestStream()
        try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    } else { throw 'Invalid method' }
    try { $response = $req.GetResponse() }
    catch [Net.WebException] {
        $response = $_.Exception.Response
        if (!$response) { throw }
    }
    $body = ''
    if ($req.Method -eq 'POST' -and ([int]$response.StatusCode -eq 404 -or [int]$response.StatusCode -lt 300)) {
        $reader = [IO.StreamReader]::new($response.GetResponseStream(), $utf8)
        try {
            $buffer = [char[]]::new(8192)
            $builder = [Text.StringBuilder]::new()
            while (($count = $reader.Read($buffer, 0, $buffer.Length)) -gt 0) {
                if ($builder.Length + $count -gt 2097152) { throw 'Response too large' }
                [void]$builder.Append($buffer, 0, $count)
            }
            $body = $builder.ToString()
        } finally { $reader.Dispose() }
    }
    $result = @{status=[int]$response.StatusCode; body=$body; requestId=$response.Headers['x-request-id']}
} catch {
    $exception = $_.Exception
    while ($exception.InnerException -and !($exception -is [Net.WebException])) { $exception = $exception.InnerException }
    $code = if ($exception -is [Net.WebException]) { $exception.Status.ToString() } else { 'TransportFailure' }
    if ($response) { $code = 'ResponseReadFailure' }
    $result = @{error=$code}
} finally {
    if ($response) { $response.Close() }
    $inputReader.Dispose()
}
$outputWriter.Write((ConvertTo-Json -Compress -InputObject $result))
$outputWriter.Dispose()
