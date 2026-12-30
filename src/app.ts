import express, { type Request, type Response, type NextFunction } from 'express';
import api_routes from './routes/api.routes';
import { HttpError } from './utils/HttpError';

const app = express();
app.use(express.json());

app.get('/', (_req, res) => {
  console.log('/');
  return res.json({
    mensaje: '👋 Bienvenido al microservicio Users_ts',
    descripcion: 'API para gestión de usuarios con verificación, registro y seguridad.',
    version: '0.0.1',
    // endpoints_utiles: [
    // { metodo: 'GET', ruta: '/api/users' },
    // { metodo: 'POST', ruta: '/api/users/register' }
    // ],
    estado: '✅ activo'
  });
});

app.use('/api', api_routes);

app.use((_req, res) => {
  console.log('/404');
  return res.status(404).json({ error: 'Ruta no encontrada' });
});

// Manejador de errores: debe ir último y tener 4 parámetros
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // JSON mal formado en el body (lo lanza express.json())
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'JSON inválido en el cuerpo de la petición' });
    return;
  }

  console.error('❌ Error no controlado:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

export default app;
