const { z } = require('../../shared/validation');
const location = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
exports.validLocation = (coordinates) => location.safeParse(coordinates).success;
