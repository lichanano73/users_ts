# Users_ts

API REST de usuarios con Node.js, TypeScript, Express, Sequelize (MySQL), JWT, bcrypt y Zod.

Esta documentación describe el código actual: inicio de sesión, verificación de tokens, creación de usuarios por administradores, listado y actualización de perfiles. Estos endpoints usan MySQL; `src/services/users_data.json` es parte de un servicio auxiliar y no administra los usuarios autenticados.

## Instalación y configuración

Requisitos: Node.js 20 o superior recomendado, npm y MySQL 8.x o compatible en ejecución.

```bash
git clone https://github.com/lichanano73/users_ts.git
cd users_ts
npm install
```

Creá `.env` en la raíz tomando `.env.example` como referencia:

```ini
PORT=3001
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=users_db
DB_USER=root
DB_PASS=tu_password_mysql
JWT_SECRET=una_clave_secreta_para_desarrollo
```

La configuración se valida con Zod antes de iniciar:

| Variable | Regla actual |
| --- | --- |
| `PORT` | Cadena no vacía, convertida a número. Si no existe, usa `8000`. |
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS` | Cadenas no vacías. La contraseña de MySQL no puede estar vacía. |
| `DB_PORT` | Solo dígitos. Si no existe, usa `3306`. |
| `JWT_SECRET` | Al menos 6 caracteres. |

Los valores predeterminados se aplican cuando la variable no existe, no cuando está vacía. Completá los campos de `.env.example` antes de usarlo como `.env`. Los valores de este documento son ejemplos para desarrollo.

## Base de datos y primer administrador

Creá la base en MySQL:

```sql
CREATE DATABASE users_db
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;
```

El arranque comprueba la conexión, pero **no crea ni migra tablas automáticamente**. No hay un comando de migraciones ni de carga inicial en `package.json`.

Para preparar una base local nueva, este bloque de PowerShell crea las tablas faltantes y un administrador de prueba. Ejecutalo desde la raíz después de instalar dependencias y configurar `.env`, una sola vez:

```powershell
@'
require('ts-node/register');
const sequelize = require('./src/config/database').default;
const User = require('./src/models/users.model').default;
const bcrypt = require('bcrypt');

(async () => {
  try {
    await sequelize.sync();
    await User.create({
      first_name: 'Admin',
      last_name: 'Prueba',
      gender: 'Masculino',
      email: 'admin@example.com',
      password: await bcrypt.hash('Admin12345!', 10),
      type: 'admin',
      email_confirmado: true
    });
    console.log('Administrador de prueba creado');
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
})();
'@ | node
```

`sync()` sin opciones crea tablas faltantes, pero no corrige tablas existentes. Este bloque usa credenciales de prueba y no es un procedimiento de aprovisionamiento para producción. Si el administrador ya existe, no vuelvas a crearlo.

La tabla `users` tiene un ID autoincremental, datos de perfil, email único, `email_confirmado`, `type`, contraseña y marcas `createdAt` / `updatedAt`. La contraseña se almacena como hash bcrypt.

**Limitación actual:** el modelo también declara `type` con `unique: true`. Si esa restricción existe en MySQL, impide crear varios usuarios con el mismo rol. Para admitir varios clientes o administradores hay que quitarla del modelo y del índice correspondiente en la base existente; cambiar solo el modelo no modifica la tabla.

## Ejecución

```bash
npm run dev
```

Con el entorno del ejemplo, la dirección base de la API es `http://localhost:3001/api`.

| Comando | Función |
| --- | --- |
| `npm run dev` | Ejecuta `src/index.ts` con recarga mediante ts-node-dev. |
| `npm run tsc` | Compila TypeScript en `build/`. |
| `npm start` | Ejecuta `build/index.js`; requiere compilar previamente. |
| `npm run lint` | Ejecuta ts-standard. |
| `npm test` | Es un placeholder que termina con error; no hay una suite configurada. |

`GET /` devuelve un mensaje de bienvenida. No comprueba continuamente el estado de MySQL.

## Autenticación y roles

El login genera un JWT firmado con `JWT_SECRET`, con duración de **24 horas** y campos `id`, `email` y `type`. Enviá el token en las solicitudes autenticadas:

```http
Authorization: Bearer <JWT>
```

Todas las rutas bajo `/api/users` ejecutan `verifyToken`. El middleware verifica la firma, busca al usuario en MySQL y guarda su identidad y el rol actual de la base en `res.locals.user`. Las rutas administrativas también ejecutan `isAdmin`.

| Valor de `type` | Permisos |
| --- | --- |
| `admin` | Crear y listar usuarios; actualizar cualquier usuario. |
| `client` u otro valor distinto de `admin` | Actualizar su propio perfil y consultar sus datos mediante `/api/auth/ws_verifytoken`. |

`type` se asigna al crear al usuario. Actualmente no está limitado a un enum ni tiene valor predeterminado: Zod lo considera opcional, pero el modelo lo exige, por lo que hay que enviarlo al crear usuarios.

No hay pantalla ni endpoint para cambiar roles. `PUT /api/users/:id` no permite modificarlos. Para una modificación manual en MySQL:

```sql
UPDATE users
SET type = 'admin'
WHERE email = 'usuario@example.com';
```

La restricción única de `type` puede impedir esa operación si ya existe ese rol. Las siguientes solicitudes a `/api/users` consultan el rol actualizado en MySQL, aunque el token conserve el rol con el que se emitió.

## Endpoints

En los ejemplos, enviá los cuerpos de solicitud con `Content-Type: application/json`.

### POST `/api/auth` — Iniciar sesión

No requiere token.

```json
{
  "email": "admin@example.com",
  "password": "Admin12345!"
}
```

Respuesta `200` de ejemplo:

```json
{
  "usuario": {
    "id": 1,
    "first_name": "Admin",
    "avatar": null,
    "gender": "Masculino",
    "email": "admin@example.com",
    "birth": null,
    "contact": null,
    "type": "admin"
  },
  "token": "<JWT>"
}
```

Valida el email, compara la contraseña con bcrypt y rechaza usuarios cuyo correo no está confirmado. No devuelve el hash de contraseña.

| Estado | Motivo |
| --- | --- |
| `400` | Datos de inicio de sesión inválidos. |
| `401` | Usuario inexistente o contraseña incorrecta. |
| `403` | Correo sin confirmar. |
| `500` | Datos almacenados incompatibles con el esquema de respuesta u otro error interno. |

### GET `/api/auth/ws_verifytoken` — Verificar token y consultar usuario

Requiere Bearer Token. Verifica el JWT, comprueba que el ID sea un entero positivo y busca al usuario en MySQL.

Respuesta `200`: directamente el objeto mostrado dentro de `usuario` en el login, sin envoltorios `ok`, `payload` ni `usuario`.

Devuelve `401` si falta el token, es inválido o expiró, o el usuario ya no existe. Este endpoint no vuelve a comprobar `email_confirmado`.

### GET `/api/users` — Listar usuarios

Requiere token de administrador.

| Parámetro de consulta | Regla |
| --- | --- |
| `page` | Entero mayor o igual que 1; predeterminado: `1`. |
| `limit` | Entero entre 1 y 100; predeterminado: `10`. |
| `email` | Coincidencia exacta; vacío o ausente no filtra. |

Ejemplo: `GET /api/users?page=1&limit=10&email=ana@example.com`.

Respuesta `200` de ejemplo:

```json
[
  {
    "id": 2,
    "first_name": "Ana",
    "email": "ana@example.com",
    "avatar": null,
    "birth": null
  }
]
```

Devuelve un array sin total de registros ni metadatos de paginación. Parámetros de paginación inválidos generan `400`.

### POST `/api/users/add` — Crear usuario

Requiere token de administrador. **No es un endpoint de registro público.**

```json
{
  "first_name": "Ana",
  "last_name": "Prueba",
  "gender": "Femenino",
  "email": "ana@example.com",
  "password": "Cliente12345!",
  "type": "client"
}
```

| Campo | Validación actual |
| --- | --- |
| `first_name`, `last_name` | Obligatorios, mínimo 2 caracteres. |
| `gender` | Obligatorio: `Femenino`, `Masculino` o `No binario`. |
| `email` | Obligatorio, formato de email válido. |
| `password` | Obligatorio, mínimo 6 caracteres. |
| `type` | Cadena; enviar explícitamente por la exigencia del modelo. |
| `avatar` | Opcional; URL válida si se envía. |
| `birth` | Opcional; cadena interpretable como fecha. Usar `YYYY-MM-DD`. |
| `contact` | Opcional o `null`; mínimo 8 caracteres, solo números, `+`, `-`, espacios y paréntesis. |

El controlador valida con Zod, comprueba que no exista el email y genera el hash con bcrypt (costo 10).

Respuesta `201`: registro creado sin `password`, con su ID, datos de perfil, rol, `email_confirmado` y marcas de tiempo. El correo queda sin confirmar (`false`). Enviar `email_confirmado: true` en el cuerpo no lo confirma, porque no forma parte del esquema de entrada.

Errores: `400` por datos inválidos, `409` por email ya registrado y `403` si el usuario no es administrador. Repetir un rol puede causar un error de base de datos por la restricción única de `type`.

### PUT `/api/users/:id` — Actualizar perfil

Requiere token. Un administrador puede actualizar cualquier usuario; los demás solo el propio.

```json
{
  "first_name": "Ana Actualizada",
  "avatar": "https://example.com/avatar.png"
}
```

Admite `first_name`, `last_name`, `gender`, `avatar`, `birth` y `contact`, todos opcionales y con las validaciones de creación. Los campos ajenos al esquema se descartan. No permite modificar `email`, `password`, `type` ni `email_confirmado`.

Respuesta `200`: registro actualizado sin contraseña. Errores: `400` por ID o datos inválidos, `403` al modificar un usuario ajeno sin ser administrador y `404` si el usuario autorizado a modificar no existe.

## Confirmación de correo

**Todavía no hay envío de emails, generación de enlaces ni endpoint de confirmación.** Los usuarios nuevos quedan con `email_confirmado = false`, y el login los rechaza hasta que se confirmen.

Para continuar una prueba local, confirmá manualmente en MySQL:

```sql
UPDATE users
SET email_confirmado = 1
WHERE email = 'ana@example.com';

SELECT id, email, email_confirmado
FROM users
WHERE email = 'ana@example.com';
```

Cuando el valor sea `1`, repetí el login. No hace falta reiniciar el servidor. La confirmación real mediante un enlace sigue pendiente.

## Prueba completa con Postman

Usá `http://localhost:3001` como servidor con el puerto del ejemplo. En solicitudes con cuerpo, seleccioná **Body → raw → JSON**. Para las protegidas, usá **Authorization → Bearer Token**.

1. Prepará la base y el administrador con los pasos anteriores; ejecutá `npm run dev`.
2. Hacé `POST /api/auth` con las credenciales del administrador. Esperá `200` y guardá `token`.
3. Con ese token, hacé `GET /api/auth/ws_verifytoken`. Debe devolver sus datos.
4. Con ese token, hacé `POST /api/users/add` con el cliente de ejemplo. Esperá `201` y guardá el ID del cliente.
5. Repetí la creación con el mismo email. Debe devolver `409`.
6. Comprobá la persistencia en MySQL y que la contraseña sea un hash:

   ```sql
   SELECT id, email, type, email_confirmado, password
   FROM users
   WHERE email = 'ana@example.com';
   ```

7. Hacé login con el cliente. Antes de confirmar el correo debe devolver `403`.
8. Confirmá el correo con el SQL anterior y repetí el login. Esperá `200` y guardá el token del cliente.
9. Probá los permisos de la tabla siguiente, reemplazando los identificadores por los reales.

| Solicitud | Autenticación | Resultado esperado |
| --- | --- | --- |
| `GET /api/users` | Administrador | `200`. |
| `GET /api/users` | Cliente | `403`. |
| `POST /api/users/add` | Cliente | `403`. |
| `GET /api/users` | Sin token | `401`. |
| `GET /api/auth/ws_verifytoken` | Cliente | `200`, datos del cliente. |
| `PUT /api/users/ID_CLIENTE` con `{"first_name":"Ana Actualizada"}` | Mismo cliente | `200`. |
| `PUT /api/users/ID_ADMIN` con ese mismo cuerpo | Cliente | `403`. |
| `POST /api/auth` con contraseña incorrecta | Sin token | `401`. |

## Formato de errores y limitaciones actuales

- Los controladores pasan errores a Express mediante `next(error)`. `HttpError` incluye `status`, que el manejador predeterminado de Express utiliza para el estado HTTP, pero no hay un middleware global de errores JSON. Esas respuestas pueden ser HTML.
- Los errores capturados por los middlewares de autenticación se devuelven como JSON: `{"error":"mensaje"}`.
- En `/api/users`, los errores de firma o expiración del JWT actualmente terminan en `500`; `/api/auth/ws_verifytoken` los convierte en `401`.
- El middleware de `/api/users` devuelve `500` si el usuario del token ya no existe.
- El manejador de rutas inexistentes devuelve `{"mensaje":"Respuesta 404 "}` sin fijar el estado HTTP: actualmente responde `200`.
- No hay registro público, confirmación por correo, recuperación de contraseña, renovación de tokens ni cierre de sesión con revocación de JWT.
- Para admitir varios usuarios del mismo rol falta corregir la restricción única de `type`. También falta restringir los roles válidos y definir un valor predeterminado.

## Estructura

```text
src/
├─ app/             # Controladores de autenticación y usuarios
├─ config/          # Variables de entorno y conexión MySQL
├─ middlewares/     # Verificación de JWT y permisos de administrador
├─ models/          # Modelo Sequelize de usuarios
├─ routes/          # Rutas montadas bajo /api
├─ services/        # Servicio auxiliar basado en JSON
├─ utils/           # HttpError y asyncHandler
├─ validators/      # Esquemas Zod
├─ types.d.ts
├─ app.ts           # Configuración de Express
└─ index.ts         # Conexión e inicio del servidor
```

## Licencia

El README anterior declara GNU GPL v3.0, mientras que `package.json` indica `ISC`. Esta discrepancia está pendiente de resolución; esta actualización no establece una elección nueva de licencia.
