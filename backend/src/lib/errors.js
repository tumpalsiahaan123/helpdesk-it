// AppError lets route code throw an error with an HTTP status and a short code.
class AppError extends Error {
  constructor(status, message, code = 'ERROR', details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (msg, details) => new AppError(400, msg, 'BAD_REQUEST', details);
const unauthorized = (msg = 'Authentication required') => new AppError(401, msg, 'UNAUTHORIZED');
const forbidden = (msg = 'You do not have permission to do this') => new AppError(403, msg, 'FORBIDDEN');
const notFound = (msg = 'Resource not found') => new AppError(404, msg, 'NOT_FOUND');
const conflict = (msg) => new AppError(409, msg, 'CONFLICT');

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict };
