class ApiError extends Error {
  constructor(status, message, code = undefined, details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Wrap async route handlers so rejected promises reach the error handler. */
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/** Read zod errors into a friendly message and field map. */
function zodToApiError(err) {
  const fieldErrors = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || 'form';
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  const first = err.issues[0];
  const message = first ? first.message : 'Please check the submitted data.';
  return new ApiError(400, message, 'VALIDATION_ERROR', fieldErrors);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.details ? { errors: err.details } : {}),
    });
  }

  if (err && err.name === 'ZodError') {
    const apiErr = zodToApiError(err);
    return res.status(apiErr.status).json({
      message: apiErr.message,
      code: apiErr.code,
      errors: apiErr.details,
    });
  }

  if (err && err.name === 'ValidationError' && err.errors) {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: messages.join(', '), code: 'VALIDATION_ERROR' });
  }

  if (err && err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid identifier format', code: 'BAD_ID' });
  }

  if (err && err.code === 11000) {
    return res.status(409).json({ message: 'This record already exists.', code: 'DUPLICATE' });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Request body must be valid JSON', code: 'BAD_JSON' });
  }

  console.error('[Server] Unhandled error:', err && err.message ? err.message : err);
  return res.status(500).json({ message: 'Something went wrong on the server.', code: 'SERVER_ERROR' });
}

/** 404 handler for unknown API routes. */
function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

module.exports = { ApiError, asyncHandler, errorHandler, notFoundHandler };
