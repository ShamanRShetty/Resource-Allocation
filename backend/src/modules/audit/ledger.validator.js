const { z, identifier, validate } = require('../../shared/validation');
const search = z.looseObject({ query: identifier });
exports.validateSearch = (query) => validate(search, query, 'Search query is required');
