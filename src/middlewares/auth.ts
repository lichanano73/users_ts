import { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import UserModel from '../models/users.model';
import config from '../config/config';

class MiddlewareError extends Error {
  public readonly status: number;

  constructor (status: number, message: string) {
    super(message);
    this.name = 'MiddlewareError';
    this.status = status;
  }
}

export const verifyToken: RequestHandler = (req, res, next) => {
  console.log('--- Middleware verifyToken ---');
  void (async () => {
    try {
      const authHeader = req.headers.authorization;
      if (authHeader === undefined || !authHeader.startsWith('Bearer ')) {
        throw new MiddlewareError(401, 'Token no proporcionado');
      }

      const token = authHeader.split(' ')[1];
      if (token === undefined || token.length === 0) {
        throw new MiddlewareError(401, 'Token inválido');
      }
      const decoded = jwt.verify(token, config.jwt_secret) as { id: number; email: string };

      console.log('decoded', decoded);

      if (decoded.id === 0 || Number.isNaN(decoded.id)) {
        throw new MiddlewareError(401, 'Token inválido');
      }

      const myUser = await UserModel.findOne({ where: { id: decoded.id } });
      if (myUser === null || myUser.dataValues.active === false) {
        throw new MiddlewareError(401, 'Usuario no encontrado o dado de baja');
      }

      res.locals.user = { id: decoded.id, email: decoded.email, type: myUser.dataValues.type };
      next();
    } catch (error: unknown) {
      const status = error instanceof MiddlewareError ? error.status : 500;
      const message = error instanceof Error ? error.message : 'Token inválido';
      res.status(status).json({ error: message });
    }
  })();
};

export const isAdmin: RequestHandler = (req, res, next) => {
  console.log('--- Middleware isAdmin ---');
  void (async () => {
    try {
      const authHeader = req.headers.authorization;
      if (authHeader === undefined || !authHeader.startsWith('Bearer ')) {
        throw new MiddlewareError(401, 'Token no proporcionado');
      }

      const token = authHeader.split(' ')[1];
      if (token === undefined || token.length === 0) {
        throw new MiddlewareError(401, 'Token inválido');
      }

      const decoded = jwt.verify(token, config.jwt_secret) as { id: number; email: string; type: string };
      const myUser = await UserModel.findOne({ where: { id: decoded.id } });
      if (myUser === null) {
        throw new MiddlewareError(500, 'Usuario no encontrado');
      }
      if (myUser.dataValues.type !== 'admin') {
        throw new MiddlewareError(403, 'Acceso denegado: se requieren privilegios de administrador');
      }

      next();
    } catch (error: unknown) {
      const status = error instanceof MiddlewareError ? error.status : 500;
      const message = error instanceof Error ? error.message : 'Error interno';
      res.status(status).json({ error: message });
    }
  })();
};
