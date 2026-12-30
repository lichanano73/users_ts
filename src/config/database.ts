import { Sequelize } from 'sequelize';
import config from './config';

const sequelize = new Sequelize(
  config.db.name,
  config.db.user,
  config.db.pass,
  {
    host: config.db.host,
    port: config.db.port,
    dialect: 'mysql',
    logging: false
  }
);

export const connectDB = async (): Promise<void> => {
  try {
    await sequelize.authenticate();
    console.log('✅ Conexión a la base de datos establecida correctamente.');
  } catch (error: unknown) {
    console.error('❌ Error al conectar con la base de datos:', error);
    throw error;
  }
};

export default sequelize;
