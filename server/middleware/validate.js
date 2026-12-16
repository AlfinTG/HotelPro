/** Validate req.body with a zod schema. On failure, throw a ZodError handled centrally. */
function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body || {});
    if (!result.success) {
      return next(result.error);
    }
    req.body = result.data;
    return next();
  };
}

/** Validate req.query with a zod schema. Stores parsed values in res.locals.query. */
function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query || {});
    if (!result.success) {
      return next(result.error);
    }
    res.locals.query = result.data;
    return next();
  };
}

module.exports = { validateBody, validateQuery };
