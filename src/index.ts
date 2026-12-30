import app from './app';
import config from './config/config';
import { connectDB } from './config/database';

async function main (): Promise<void> {
  try {
    await connectDB();

    app.listen(config.port, () => {
      console.log(`Servidor corriendo en port ${config.port}`);
    });
  } catch (error) {
    console.error('Error al iniciar el servidor:', error);
    process.exitCode = 1;
  }
}

void main();
