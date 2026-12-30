import type { Request, Response, NextFunction } from 'express';
import UserModel from '../models/users.model';
import { LoginSchema } from '../validators/auth.validator';
import { NonSensitiveInfoUserShema } from '../validators/user.validator';
import { HttpError } from '../utils/HttpError';
import config from '../config/config';
import bcrypt from 'bcrypt';
import jwt, { type JwtPayload } from 'jsonwebtoken';

/* 1.1 Login */

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validator = LoginSchema.safeParse(req.body);

    if (!validator.success) {
      throw new HttpError(400, 'Datos de inicio de sesión inválidos');
    }

    const loginData = validator.data;

    const myUser = await UserModel.findOne({
      where: { email: loginData.email }
    });

    if (myUser === null) {
      throw new HttpError(401, 'Credenciales incorrectas');
    }

    const userResult = myUser.dataValues;

    const match = await bcrypt.compare(
      loginData.password,
      userResult.password
    );

    if (!match) {
      throw new HttpError(401, 'Credenciales incorrectas');
    }

    if (userResult.active === false) {
      throw new HttpError(403, 'El usuario está dado de baja');
    }

    if (userResult.email_confirmado === false) {
      throw new HttpError(
        403,
        'Debe confirmar su dirección de correo electrónico'
      );
    }

    const resultUser = NonSensitiveInfoUserShema.safeParse(userResult);

    if (!resultUser.success) {
      throw new HttpError(500, 'Error al validar los datos del usuario');
    }

    const tokenGenerate = jwt.sign(
      {
        id: userResult.id,
        email: userResult.email,
        type: userResult.type
      },
      config.jwt_secret,
      { expiresIn: '24h' }
    );

    res.status(200).json({
      usuario: resultUser.data,
      token: tokenGenerate
    });
  } catch (error: unknown) {
    next(error);
  }
};

/* 1.2 Verify Token */

export const verifyToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader === undefined || !authHeader.startsWith('Bearer ')) {
      throw new HttpError(401, 'Token no proporcionado');
    }

    const token = authHeader.slice(7);

    let decoded: string | JwtPayload;

    try {
      decoded = jwt.verify(token, config.jwt_secret);
    } catch {
      throw new HttpError(401, 'Token inválido o expirado');
    }

    if (
      typeof decoded === 'string' ||
      typeof decoded.id !== 'number' ||
      !Number.isSafeInteger(decoded.id) ||
      decoded.id <= 0
    ) {
      throw new HttpError(401, 'Token inválido');
    }

    const myUser = await UserModel.findOne({
      where: { id: decoded.id }
    });

    if (myUser === null || myUser.dataValues.active === false) {
      throw new HttpError(401, 'Token inválido');
    }

    const userResult = myUser.dataValues;
    const resultUser = NonSensitiveInfoUserShema.safeParse(userResult);

    if (!resultUser.success) {
      throw new HttpError(500, 'Error al validar los datos del usuario');
    }

    res.status(200).json(resultUser.data);
  } catch (error: unknown) {
    next(error);
  }
};
