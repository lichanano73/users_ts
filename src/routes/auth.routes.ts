import express from 'express';
import * as auth_c from '../app/auth.controllers';
import { asyncHandler } from '../utils/asyncHandler';

const router = express.Router();

router.post('/', asyncHandler(auth_c.login));
router.get('/ws_verifytoken', asyncHandler(auth_c.verifyToken));

export default router;
