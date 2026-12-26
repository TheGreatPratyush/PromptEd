/**
 * Central Express error-handling middleware.
 * Avoids leaking internal stack traces or secrets in responses.
 */
function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500 ? 'An unexpected server error occurred.' : err.message;

  if (process.env.NODE_ENV !== 'production') {
    console.error(`[Error ${statusCode}]:`, err.message);
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
}

module.exports = errorHandler;
