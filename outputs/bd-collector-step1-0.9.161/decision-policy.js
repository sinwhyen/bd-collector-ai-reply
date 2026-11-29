(function(g){'use strict';const config={
  "version": "decision-policy-20261112-repeat-sample-v2",
  "confirmed": true,
  "confirmedScope": "所有现有店铺，负责人本轮确认",
  "shops": [
    "TH",
    "PH",
    "MY",
    "TH_SWIM",
    "PH_SWIM",
    "VN"
  ],
  "thresholds": {
    "unitsSold": 500,
    "fulfillmentRate": 60,
    "videoMax": 1000
  },
  "sampleReapply": {
    "monthlySalesComparator": ">",
    "monthlySalesItems": 3,
    "applicationOnly": true
  },
  "rules": [
    {
      "intent": "sample_or_collaboration",
      "qualification": "fail",
      "decision": "reject_qualification"
    },
    {
      "intent": "sample_or_collaboration",
      "qualification": "manual",
      "decision": "pending"
    },
    {
      "intent": "sample_or_collaboration",
      "qualification": "pass",
      "decision": "buy_sample_refund"
    }
  ],
  "standards": {
    "jj1": {
      "id": "STD_JJ1",
      "label": "话术整理 jj,1",
      "zh": "亲爱的，非常感谢你帮忙推广我们的产品！我们很看重你的积极性😊\n\n目前你的销量还没有达到我们的合作标准，你需要提高你的月销量。\n\n这是我们的规则：你可以把商品放到你的橱窗，或者把商品链接附在你的视频和图片里面，可以使用AI智能。当一个月卖出超过 3 件，你就可以申请免费样品。\n\n不用担心，很多内容创作者都是这样做并且取得很好的销量。不少人发布内容之后很快就拿到很多订单。",
      "languages": {
        "PH": {
          "text": "Mahal, maraming salamat sa pag‑promote ng aming mga produkto! Pinapahalagahan namin ang iyong sigla😊\nSa kasalukuyan, hindi pa umaabot ang iyong mga benta sa aming pamantayan sa pakikipagtulungan. Kailangan mong itaas ang iyong buwanang benta.\nIto ang aming panuntunan: Maaari mong ilagay ang produkto sa iyong showcase, o ilakip ang link ng produkto sa iyong mga video at larawan, maaari kang gumamit ng AI tool. Kapag nakabenta ka ng higit sa tatlong piraso sa loob ng isang buwan, maaari kang mag‑aplay para sa libreng sample.\nHuwag kang mag‑alala. Maraming content creator ang gumagawa nito at nakakamit ang magandang benta. Marami sa kanila ang nakakuha ng maraming order kaagad matapos mag‑post ng nilalaman.",
          "source": {
            "file": "话术整理-菲泰南.xls",
            "sheet": "杨勤辉",
            "cell": "E3"
          },
          "translation": false
        },
        "TH": {
          "text": "ที่รัก ขอบคุณมากที่ช่วยโปรโมตสินค้าของเรา เราชื่นชมความกระตือรือร้นของคุณ😊\n\nปัจจุบันยอดขายของคุณยังไม่ถึงเกณฑ์การร่วมมือ คุณจำเป็นต้องเพิ่มยอดขายรายเดือน\n\nนี่คือกฎของเรา: คุณสามารถวางสินค้าไว้ในหน้าตู้แสดงสินค้า หรือแนบลิงก์สินค้าไว้ในวิดีโอและรูปภาพของคุณ สามารถใช้เครื่องมือ AI ได้ เมื่อขายสินค้าได้มากกว่า 3 ชิ้นต่อเดือน คุณจึงสามารถสมัครรับตัวอย่างสินค้าฟรี\n\nไม่ต้องกังวล ครีเอเตอร์หลายคนทำแบบนี้และได้ยอดขายที่ดี หลายคนได้รับออเดอร์จำนวนมากไม่นานหลังจากโพสต์เนื้อหา",
          "source": {
            "file": "话术整理-菲泰南.xls",
            "sheet": "总表",
            "cell": "H3"
          },
          "translation": false
        },
        "VN": {
          "text": "Thân mến, cảm ơn bạn rất nhiều vì đã giúp quảng bá sản phẩm của chúng tôi! Chúng tôi rất trân trọng sự nhiệt tình của bạn😊\n\nHiện tại doanh số của bạn chưa đạt tiêu chuẩn hợp tác, bạn cần nâng cao doanh số hàng tháng.\n\nĐây là quy tắc của chúng tôi: Bạn có thể đặt sản phẩm vào tủ trưng bày, hoặc đính kèm liên kết sản phẩm vào video và hình ảnh của bạn, có thể sử dụng công cụ AI. Bạn có thể đăng ký nhận mẫu hàng miễn phí khi bán được hơn 3 sản phẩm trong một tháng.\n\nĐừng lo lắng, nhiều người sáng tạo nội dung làm như vậy và đạt được doanh số tốt. Nhiều người nhận được rất nhiều đơn hàng ngay sau khi đăng nội dung.",
          "source": {
            "file": "话术整理-菲泰南.xls",
            "sheet": "总表",
            "cell": "I3"
          },
          "translation": false
        },
        "MY": {
          "text": "Sayang, terima kasih banyak kerana membantu mempromosikan produk kami! Kami sangat menghargai semangat Syg😊\n\nBuat masa ini, jualan Syg belum mencapai standard kerjasama kami. Syg perlu meningkatkan jualan bulanan.\n\nIni peraturan kami: Syg boleh tambah produk ke showcase, atau letakkan pautan produk dalam video dan gambar Syg, dan boleh gunakan alat AI. Apabila Syg menjual lebih daripada 3 unit dalam sebulan, Syg boleh memohon sampel percuma.\n\nJangan risau, ramai content creator bermula dengan cara ini dan mendapat jualan yang baik. Ramai menerima banyak pesanan tidak lama selepas memuat naik kandungan.",
          "source": {
            "file": "话术整理-菲泰南.xls",
            "sheet": "总表",
            "cell": "F3"
          },
          "translation": true
        }
      },
      "en": "Dear, thank you so much for helping promote our products! We really appreciate your enthusiasm😊\n\nAt the moment, your sales have not yet reached our collaboration standard, so you need to build up your monthly sales.\n\nHere is our rule: you can add the product to your showcase, or attach the product link to your videos and photos, and you can use AI tools. Once you sell more than 3 items in a month, you can apply for a free sample.\n\nDo not worry—many content creators start this way and achieve good sales. Many have received plenty of orders soon after posting their content.",
      "englishTranslation": true,
      "note": "既有当地语原文保留；英文和马来语为AI补译，待当地BD校对。"
    },
    "jj3": {
      "id": "STD_JJ3",
      "enabled": false,
      "reason": "库存及2000申请/1000已发等历史数字未确认，不能作为当前事实"
    }
  },
  "sourceSha256": "e0609f1e3a523d0364c9a0b1e2930003c8806f2953de5b2b28867766407f5870",
  "repeatSampleReview": {
    "enabled": true,
    "confirmedBy": "负责人2026-11-12明确要求，桌面场景文档新增行",
    "reason": "转人工查看当前销售量：历史有样品批准/打包/发货记录，达人本次再次申请样品。人工确认前不催视频、不自动承诺或拒绝新样品。"
  }
};g.BDC_DECISION_CONFIG=config;if(typeof module!=='undefined')module.exports=config;})(globalThis);
