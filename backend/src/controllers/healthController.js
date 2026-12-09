function getHealth(req, res) {
  res.json({
    status: 'ok',
    service: 'StockSphere API'
  });
}

module.exports = {
  getHealth
};
