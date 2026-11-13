// 状态选项的唯一配置；不迁移或修改已保存记录。
(() => {
const SAMPLE_TYPES = ['买样返款', '免费样品'];
  const OUTCOMES = {
    '买样返款': ['未读未回', '已读未回', '破冰', '购物车选品', '领券', '待下单', '成交', '已收货', '已好评', '已发视频', '已返款', '本月已注册', '已拉黑', '资质差暂不合作', '重复索要样品', '第三方'],
    '免费样品': ['破冰', '已发货', '视频已发', '本月已注册'],
  };
Object.values(OUTCOMES).forEach(Object.freeze);
Object.freeze(OUTCOMES); Object.freeze(SAMPLE_TYPES);
globalThis.BDC_STATUS_CONFIG = Object.freeze({ SAMPLE_TYPES, OUTCOMES });
})();
