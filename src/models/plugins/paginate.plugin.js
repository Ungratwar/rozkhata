module.exports = (filtered, page, limit) => {
  return {
    results: filtered.slice((page - 1) * limit, page * limit),
    page,
    limit,
    totalPages: Math.ceil(filtered.length / limit),
    totalResults: filtered.length,
  };
};
