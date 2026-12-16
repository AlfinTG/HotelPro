const express = require('express');
const ctrl = require('../controllers/publicController');
const { validateQuery } = require('../middleware/validate');

const router = express.Router();

router.get('/offers', ctrl.listPublicOffers);
router.get('/hotels/meta', ctrl.getMeta);
router.get('/hotels', ctrl.listHotels);
router.get('/hotels/:slug', ctrl.getHotel);
router.get('/hotels/:slug/availability', validateQuery(ctrl.schemas.availabilityQuerySchema), ctrl.getHotelAvailability);
router.get('/room-types/:id', validateQuery(ctrl.schemas.roomTypeQuerySchema), ctrl.getRoomType);

module.exports = router;
