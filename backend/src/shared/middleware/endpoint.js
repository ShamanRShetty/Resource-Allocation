// Express 4 does not forward rejected promises. Pass only command data to services.
module.exports = function endpoint(work, status = 201, failureMessage = 'Could not save record') {
  return async function handle(req, res, next) {
    res.locals.failureMessage = failureMessage;
    res.locals.route = req.baseUrl + req.route.path;
    try {
      const { body, params, query, user } = req;
      const result = await work({ body, params, query, user });
      if (req.baseUrl === '/api/auth' && result?.user?.id) res.locals.actor = result.user.id;
      if (req.baseUrl === '/api/operations' && result?._id) res.locals.target = result._id;
      res.status(status).json(result);
    } catch (error) {
      next(error);
    }
  };
};
