import express from 'express';
import * as us_con from '../app/users.controllers';
import { isAdmin } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = express.Router();

router.get('/', isAdmin, asyncHandler(us_con.getAllUsers));
router.post('/add', isAdmin, asyncHandler(us_con.addUser));
router.put('/:id', asyncHandler(us_con.updateUser));
router.delete('/:id', isAdmin, asyncHandler(us_con.deleteUser));

export default router;
