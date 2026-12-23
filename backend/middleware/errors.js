class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Express 4 does not catch rejected promises, so every async route is wrapped.
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

const notFound = (req, res, next) => next(new HttpError(404, 'Not found'));

const errorHandler = (production) => (err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  const message =
    err.type === 'entity.too.large'
      ? 'That is too much data to save at once.'
      : err.type === 'entity.parse.failed'
        ? 'The request was not valid JSON.'
        : status >= 500 && production && !(err instanceof HttpError)
          ? 'Something went wrong on the server. Please try again.'
          : err.message;
  res.status(status).json({ success: false, message });
};

module.exports = { HttpError, wrap, notFound, errorHandler };
