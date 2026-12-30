import type { Request, Response, NextFunction } from 'express';
import UserModel from '../models/users.model';
import type { OmitSensitiveInfoUser } from '../types';
import { HttpError } from '../utils/HttpError';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { UserSchema } from '../validators/user.validator';

const UpdateUserSchema = UserSchema.partial().omit({
  email: true,
  password: true,
  type: true
});

const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  email: z.string().default('')
});

/* 2.1 GET ALL USERS */

export const getAllUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const parsed = PaginationSchema.safeParse(req.query);

    if (!parsed.success) {
      throw new HttpError(400, 'Parámetros de paginación inválidos');
    }

    const { page, limit, email } = parsed.data;
    const offset = (page - 1) * limit;

    const whereClause = email !== '' ? { email } : {};

    const users = await UserModel.findAll({
      where: whereClause,
      attributes: ['id', 'first_name', 'email', 'avatar', 'birth', 'active'],
      limit,
      offset
    });

    res.status(200).json(users);
  } catch (error: unknown) {
    next(error);
  }
};

/* 2.2 ADD USER */

export const addUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validator = UserSchema.safeParse(req.body);

    if (!validator.success) {
      throw new HttpError(400, 'Datos del usuario inválidos');
    }

    const userData = validator.data;

    const existing = await UserModel.findOne({
      where: { email: userData.email }
    });

    if (existing !== null) {
      throw new HttpError(409, 'El email ya está registrado');
    }

    const hashedPassword = await bcrypt.hash(userData.password, 10);

    const result = await UserModel.create({
      ...userData,
      password: hashedPassword
    });

    const { password: _password, ...newUser } = result.toJSON();
    const resultUser: OmitSensitiveInfoUser = newUser;

    res.status(201).json(resultUser);
  } catch (error: unknown) {
    next(error);
  }
};

/* 2.3 UPDATE USER */

export const updateUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new HttpError(400, 'ID inválido');
    }

    const parsed = UpdateUserSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Datos de actualización inválidos');
    }

    const authUser: unknown = res.locals.user;

    if (
      typeof authUser !== 'object' ||
      authUser === null ||
      !('id' in authUser) ||
      !('type' in authUser) ||
      typeof authUser.id !== 'number' ||
      typeof authUser.type !== 'string'
    ) {
      throw new HttpError(401, 'Usuario no autenticado');
    }

    if (authUser.type !== 'admin' && authUser.id !== id) {
      throw new HttpError(
        403,
        'No tienes permiso para actualizar este usuario'
      );
    }

    const user = await UserModel.findByPk(id);

    if (user === null) {
      throw new HttpError(404, 'Usuario no encontrado');
    }

    await user.update(parsed.data);

    const { password: _password, ...clean } = user.toJSON();
    const resultUser: OmitSensitiveInfoUser = clean;

    res.status(200).json(resultUser);
  } catch (error: unknown) {
    next(error);
  }
};

/* 2.4 DELETE USER (baja lógica) */

export const deleteUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new HttpError(400, 'ID inválido');
    }

    const authUser: unknown = res.locals.user;

    if (
      typeof authUser === 'object' &&
      authUser !== null &&
      'id' in authUser &&
      authUser.id === id
    ) {
      throw new HttpError(400, 'No puedes darte de baja a ti mismo');
    }

    const user = await UserModel.findByPk(id);

    if (user === null) {
      throw new HttpError(404, 'Usuario no encontrado');
    }

    if (user.get('active') === false) {
      throw new HttpError(409, 'El usuario ya está dado de baja');
    }

    await user.update({ active: false });

    res.status(200).json({ mensaje: 'Usuario dado de baja', id });
  } catch (error: unknown) {
    next(error);
  }
};
