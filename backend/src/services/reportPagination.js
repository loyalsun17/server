function parseListPagination(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(query.pageSize) || Number(query.limit) || 10)
  );
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function parseRowPagination(query = {}) {
  const rowPage = Math.max(1, Number(query.rowPage) || 1);
  const rowPageSize = Math.min(
    100,
    Math.max(1, Number(query.rowPageSize) || Number(query.pageSize) || 25)
  );
  return { rowPage, rowPageSize, offset: (rowPage - 1) * rowPageSize };
}

function paginateMeta(total, page, pageSize) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
  return { page, pageSize, total, totalPages };
}

function slicePage(items, offset, pageSize) {
  return items.slice(offset, offset + pageSize);
}

module.exports = {
  parseListPagination,
  parseRowPagination,
  paginateMeta,
  slicePage,
};
