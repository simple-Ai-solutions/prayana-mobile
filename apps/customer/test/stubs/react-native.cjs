const Platform = { OS: 'android', select: (o) => (o.android !== undefined ? o.android : o.default) };
module.exports = { Platform, default: { Platform } };
