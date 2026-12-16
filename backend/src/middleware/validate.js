// Validates part of the request with a zod schema.
// Parsed body replaces req.body; parsed query/params go to req.validated
// (in Express 5 req.query is read-only).
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.parse(req[source] ?? {});
    if (source === 'body') {
      req.body = parsed;
    } else {
      req.validated = { ...(req.validated || {}), [source]: parsed };
    }
    next();
  };
}

module.exports = validate;
