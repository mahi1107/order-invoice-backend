/**
 * Consistent JSON response helpers.
 */
const sendSuccess = (res, statusCode = 200, message = 'Success', data = null, meta = null) => {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
};

const sendPaginated = (res, { message = 'Success', items, total, page, limit }) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return sendSuccess(res, 200, message, items, {
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  });
};

module.exports = {
  sendSuccess,
  sendPaginated,
};
