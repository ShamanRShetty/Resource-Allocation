class AppError extends Error {
  constructor(status, details) {
    const { message, ...fields } = typeof details === 'string' ? { message: details } : details;
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

function reject(status, message) {
  throw new AppError(status, message);
}

const codes = {
  400: 'INVALID_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
  503: 'UNAVAILABLE'
};

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = 500;
  let message = res.locals.failureMessage || 'Internal server error';
  let fields = {};
  if (error instanceof AppError) {
    status = error.status;
    message = error.message;
    fields = error.fields;
  } else if (error.code === 11000) {
    status = 409;
    message = 'Record already exists';
  } else if (['ValidationError', 'CastError'].includes(error.name)) {
    status = 400;
    message = 'Invalid record fields';
  } else if (error.status >= 400 && error.status < 500) {
    status = error.status;
    message = status === 413 ? 'Payload too large' : 'Invalid request body';
  }
  res
    .status(status)
    .json({
      ...fields,
      success: false,
      message,
      code: codes[status] || 'INVALID_REQUEST',
      requestId: req.id
    });
}

module.exports = { AppError, reject, errorHandler };
