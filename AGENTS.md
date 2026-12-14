# AGENTS.md — Centro de Rehabilitación AA

> Guía para agentes de codificación. Si no conoces el proyecto, lee este archivo antes de tocar código.

---

## 1. Visión general

**Centro de Rehabilitación AA** es una aplicación web tipo PWA para la gestión interna de un centro de Alcohólicos Anónimos. Permite administrar pacientes, pagos, visitas, autorizaciones médicas, fichas médicas, tareas del centro, usuarios/roles, profesionales, reportes y configuración. Incluye ficha unificada por paciente y está optimizada para móvil y tablet.

**Estado actual del proyecto: piloto en GitHub Pages.**

- Deploy real: GitHub Pages (`https://lojanoe.github.io/MANEJO_CENTRO_AA/`).
- El workflow de Firebase (`.github/workflows/deploy.yml.disabled`) está deshabilitado; **no reactivarlo**.
- Las Cloud Functions existen en `functions/` pero **no se despliegan ni se usan** en el piloto. Las operaciones de Google Drive (backups) y Firebase Storage (imágenes) se realizan en el frontend.
- Hay dos centros (mujeres y hombres) con datos separados; las reglas de Firestore del repo protegen la separación **por centro** (ver §6), no los permisos por módulo.

---

## 2. Arquitectura y stack

### Frontend (`apps/web/`)

| Tecnología | Uso |
|------------|-----|
| React 18 | UI declarativa |
| Vite 5 | Build y dev server |
| TypeScript 5.6 | Tipado estricto |
| TailwindCSS 3 + PostCSS + autoprefixer | Estilos utilitarios |
| `react-router-dom` | Enrutamiento (HashRouter obligatorio por GitHub Pages) |
| Zustand | Estado global (`stores/authStore.ts`) |
| React Hook Form + Zod | Formularios y validación |
| `lucide-react` | Iconos |
| `date-fns` | Manipulación de fechas |
| Firebase Web SDK | Auth, Firestore, Storage (inicializado) |
| `jose` | Firma JWT para llamadas a Google Drive desde el navegador |
| `vite-plugin-pwa` | Service worker, manifest e instalación como PWA |

### Backend / Cloud Functions (`functions/`)

| Tecnología | Uso |
|------------|-----|
| Firebase Functions v2 | Funciones HTTPS onCall y scheduler |
| Firebase Admin SDK | Auth, Firestore |
| `googleapis` | Integración con Google Drive |

**Nota:** Las funciones están implementadas pero inactivas. El plan actual usa Firebase Spark (gratuito), que no permite Cloud Functions. El frontend realiza las operaciones de Drive directamente.

### Servicios externos

- **Firebase Authentication** — email/password.
- **Cloud Firestore** — base de datos principal.
- **Firebase Storage** — almacenamiento de fotos de pacientes y comprobantes de gastos/pagos.
- **Google Drive** — almacenamiento de backups JSON.

### Diagrama de alto nivel

```
┌─────────────────────┐         ┌──────────────────────┐
│   Navegador / PWA   │◄───────►│  Firebase Auth       │
│   (apps/web)        │         │  Cloud Firestore     │
│                     │◄───────►│  (reglas permisivas) │
│                     │◄───────►│  Firebase Storage    │
│  jose JWT ──────────┼────────►│  (fotos/comprobantes)│
│  (Service Account)  │         │  Google Drive API    │
│                     │         │  (backups)           │
└─────────────────────┘         └──────────────────────┘

functions/  ──►  Cloud Functions v2 (no desplegadas en piloto)
```

---

## 3. Estructura de directorios

```
MANEJO_CENTRO_AA/
├── apps/web/                 # Frontend React + PWA
│   ├── src/
│   │   ├── components/       # AuthGuard, AppShell, Header, Sidebar, UI genérico
│   │   ├── config/           # drive.ts, nav.ts (constantes de navegación y Drive)
│   │   ├── firebase/         # config, auth, firestore helpers, drive (cliente JWT), driveApi
│   │   ├── hooks/            # useCollection, useSubcollection, hooks por dominio
│   │   ├── modules/          # Pantallas funcionales (auth, dashboard, patients, ...)
│   │   ├── stores/           # Zustand (authStore)
│   │   ├── types/            # Tipos TypeScript por dominio
│   │   ├── App.tsx           # Definición de rutas
│   │   ├── main.tsx          # Entry point con HashRouter y SW
│   │   └── index.css         # Tailwind + estilos globales
│   ├── package.json
│   ├── vite.config.ts        # PWA config; base condicional a GITHUB_ACTIONS
│   ├── tsconfig*.json
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── .oxlintrc.json
├── functions/                # Cloud Functions v2 (TypeScript)
│   ├── src/
│   │   ├── index.ts          # Funciones onCall + scheduler
│   │   ├── drive.ts          # Cliente Drive con Service Account
│   │   └── seed.ts           # Script de datos demo (node lib/seed.js)
│   ├── package.json
│   └── tsconfig.json
├── firebase.json             # Config de hosting, Firestore, Functions y emuladores
├── firestore.rules           # ⚠️ Reglas permisivas de piloto
├── firestore.indexes.json    # Índices compuestos usados por la app
├── .github/workflows/
│   ├── pages.yml             # Deploy activo a GitHub Pages
│   ├── ci.yml                # CI: typecheck + lint + build
│   └── deploy.yml.disabled   # Deploy a Firebase (inactivo)
├── CHECKLIST-DEPLOY.md       # Guía detallada de despliegue a Firebase
└── README.md                 # Documentación general (resumen orientado a usuarios/stakeholders)
```

### Organización del frontend

- **`modules/`**: cada carpeta representa una sección de la app. Componentes de página y formularios viven juntos aquí. Destacan `patients/PatientDetail.tsx` (ficha unificada con pagos, historial clínico y visitas) y `patients/Patients.tsx` (listado con importación Excel).
- **Exportación de expedientes**: `utils/patientDossier.ts` reúne ficha + historia clínica + pagos + visitas + autorizaciones + tareas de uno o varios pacientes (`buildDossier`/`buildDossiersFor`); `utils/patientExcel.ts` vuelca eso a un `.xlsx` de 6 hojas con `xlsx`; `modules/print/PrintPatientFile.tsx` es la vista PDF imprimible (ruta `/print/patient-file/:patientId`, sobre `PrintLayout`). La exportación masiva (`Patients.tsx`) usa lectura puntual con `getDocs`, no los hooks en vivo — evita abrir 5 listeners permanentes en la pantalla más usada solo para alimentar un botón ocasional. Cada exportación registra `logActivity({ type: 'records_exported', ... })`.
- **`firebase/`**: toda interacción con Firebase, Drive y Storage. `drive.ts` contiene la lógica JWT y subida directa a Drive (backups); `storage.ts` maneja subida/borrado de fotos y comprobantes en Firebase Storage.
- **`hooks/`**: `useCollection` y `useSubcollection` suscriben en tiempo real a Firestore e inyectan `id`. Los demás hooks (`usePatients`, `useUsers`, etc.) encapsulan lógica de dominio.
- **`types/`**: tipos planos; los campos `createdAt`/`updatedAt` se guardan como `serverTimestamp()` en Firestore.

---

## 4. Comandos de build, lint y test

### `apps/web/`

```bash
cd apps/web
npm install
npm run dev          # Servidor de desarrollo en http://localhost:5173
npm run build        # tsc -b && vite build  (verifica tipos + build)
npm run typecheck    # tsc -b --noEmit
npm run lint         # oxlint (según .oxlintrc.json)
npm run preview      # Previsualiza el build de producción
```

### `functions/`

```bash
cd functions
npm install
npm run build        # tsc  (genera lib/)
npm run lint         # eslint --ext .ts src
npm run serve        # build + firebase emulators:start --only functions
npm run deploy       # firebase deploy --only functions
```

### Emuladores de Firebase

```bash
firebase emulators:start
```

Configuración en `firebase.json`: Auth (9099), Firestore (8080), Functions (5001), Hosting (5000), UI (4000).

### Tests

**No hay tests unitarios ni de integración.** El CI solo verifica typecheck, lint y build.

---

## 5. Convenciones de código

### Idioma

- **La interfaz de usuario está en español.** Mantén textos de interfaz, mensajes de error, placeholders y notificaciones en español.
- Los comentarios y nombres de commits pueden estar en español o inglés según prefiera el equipo; el código fuente usa inglés para nombres de variables/funciones.

### TypeScript

- `strict: true` en ambos paquetes.
- En `apps/web/tsconfig.app.json`: `verbatimModuleSyntax: true`, `noUnusedLocals: true`, `noUnusedParameters: true`.
- No se permite `any` implícito; usa tipos de `types/`.

### Manejo de identificadores

- **`useCollection`** y **`useSubcollection`** inyectan el campo **`id`** (el ID del documento en Firestore), no `uid`.
- El documento de `users` tiene un campo `uid` que debe coincidir con `Auth.uid`. En `useUsers.ts` se normaliza:
  ```ts
  const users = rawUsers.map((u) => ({ ...u, uid: u.uid ?? u.id }))
  ```
- **Cuidado**: no asumas que `uid` existe siempre; operar sobre `u.uid` sin fallback puede romper el módulo Usuarios.

### Usuarios y roles

- Roles: `admin`, `medico`, `psicologo`, `trabajo_social`, `terapia_ocupacional`, `administrativo`.
- La matriz `config/permissions.ts` es la **plantilla** de cada rol. Cada usuario puede tener cambios propios (`users/{uid}.permissionOverrides`), editados en Usuarios → "Permisos"; `effectivePermissions` combina ambos. La acción `menu` oculta un módulo del menú sin quitar el acceso. El menú (`config/nav.ts`, `navItemsForUser`) se deriva de ahí. Usar siempre `usePermissions().can`.
- Los tres roles clínicos añadidos en la Fase 3/4 del expediente (`psicologo`, `trabajo_social`, `terapia_ocupacional`) tienen su propio módulo (`psychology`, `social`, `occupational`) con acceso de escritura solo para ese rol; el resto del equipo clínico (`medico`, otros roles clínicos) los ve en modo lectura y `administrativo` no tiene acceso a `psychology` (notas confidenciales) pero sí lectura a `social`/`occupational`.
- **Login por nombre de usuario**: el formulario de login acepta tanto `username` como email. El campo `username` es único y permite que una misma persona tenga varios perfiles (por ejemplo, `dr.garcia.medico` y `dr.garcia.admin`) con el mismo email de contacto.
- **No hay sign-up público.** Los usuarios se crean:
  - Manualmente en Firebase Console (Auth + documento en Firestore con `role`, `status: "Activo"` y `username`).
  - O mediante el flujo de la app en `modules/users/Users.tsx`, que usa `createAuthUser` (`firebase/auth.ts`) para crear el usuario vía Identity Toolkit REST API sin cerrar la sesión del admin actual.
- **`users` (cuentas de acceso) y `professionals` (directorio de médicos/terapeutas) son colecciones separadas que no se sincronizan solas.** `PatientForm.tsx` ("Doctor asignado") y el filtro opcional "Solo mis asignados" de `Patients.tsx` leen de `professionals`, no de `users` — darle rol `medico` a alguien en Usuarios no lo hace asignable por sí solo. `modules/users/Users.tsx` crea/vincula automáticamente el `Professional` correspondiente (`ensureProfessional`, emparejado por `uid`) al crear un usuario con rol médico o al cambiarle el rol; para cuentas médico ya existentes sin vincular, la tabla muestra un aviso `⚠️ Vincular perfil de profesional`. Si tocas ese flujo, no rompas el enlace por `uid`.

### Centros (sedes)

- `config/centers.ts`: `mujeres` (CETAD Femenino, configuración `settings/main`) y `hombres` (CETAD Masculino, `settings/hombres`). `users/{uid}.centers` define a cuáles entra cada persona (sin el campo: mujeres; admin: ambos).
- Pacientes, contabilidad, visitas, fichas, tareas, farmacia, checklist, bitácora y actividad (`CENTER_SCOPED`) y todas las subcolecciones clínicas llevan `centerId`. `users` y `professionals` son compartidas.
- El filtro está centralizado: `useCollection` y los helpers de escritura (`saveDoc`, `saveSubDoc`, `logActivity`, …) filtran y sellan el centro activo. Si escribes o lees con el SDK directamente, usa `firebase/centerQueries.ts`, o las reglas lo rechazarán.
- Un documento o colección nueva necesita: entrada en `CENTER_SCOPED` (si es por centro), regla en `firestore.rules` (no hay comodín) e índices en `firestore.indexes.json` si combina `where('centerId')` con `orderBy`. El emulador **no** exige índices compuestos.
- `settings/system.centerTagsDone` indica que los registros anteriores ya fueron etiquetados (Base de Datos → "Etiquetar registros existentes como Mujeres"). Mientras sea falso, se filtra en el cliente.
- Orden de despliegue: publicar la app → `firebase deploy --only firestore:indexes` → **todos recargan la app** → Backup → etiquetar → volver a pulsar "Revisar registros sin centro" hasta que dé 0 → `firebase deploy --only firestore:rules`. Con las reglas puestas ya no se puede etiquetar, y un documento sin `centerId` queda ilegible.

### Firestore y hooks

- Preferir `useCollection`/`useSubcollection` para listados en tiempo real.
- Para escrituras, usar helpers en `firebase/firestore.ts`: `saveDoc`, `updateDocHelper`, `removeDoc`, `saveSubDoc`, etc.
- Registrar actividad relevante con `logActivity` (se guarda en colección `activityLog`).

### Formularios

- Usar `react-hook-form` + `zod` para validación.
- Ejemplo de patrón: ver `modules/patients/PatientForm.tsx`.

### Drive

- El Service Account JSON se lee desde `VITE_DRIVE_SA_JSON` (env) en `config/drive.ts`.
- `firebase/drive.ts` implementa JWT con `jose`, cache de token, y operaciones de subida/listado/preview/eliminación.
- En producción real, estas operaciones deben moverse a Cloud Functions; en el piloto, el frontend las ejecuta directamente.
- **Nota:** Las fotos de pacientes y comprobantes de gastos/pagos se almacenan en **Firebase Storage**, no en Drive, porque las cuentas de servicio no tienen cuota de almacenamiento en Drive.

### Storage

- `firebase/storage.ts` implementa subida/borrado de archivos en Firebase Storage.
- El bucket debe tener **CORS configurado** para permitir peticiones desde `https://lojanoe.github.io` y `http://localhost:5173`.
- Configuración: crear `apps/web/cors.json` y ejecutar:
  ```bash
  gcloud storage buckets update gs://manejo-centro-aa.firebasestorage.app --cors-file=cors.json
  ```
  > Nota operativa: en el entorno de prueba, el bucket `gs://manejo-centro-aa.firebasestorage.app` no siempre se resuelve con `gcloud storage buckets update`. Si falla, configura el CORS directamente desde la consola de Firebase/Google Cloud.
- Sin CORS, las subidas desde GitHub Pages fallan con error de preflight.
- Las reglas de Storage están en **`storage.rules`** (`firebase deploy --only storage`): `backups/` solo para el administrador; el resto, para usuarios con perfil en `users/{uid}`.
  - Consultan Firestore (reglas entre servicios). El proyecto necesita el rol IAM *Firebase Rules Firestore Service Agent* para el agente de Storage; **sin él se niega todo** y el emulador no lo detecta. La consola de Storage → Reglas muestra un aviso con "Corregir problema".
  - Las URL con token que devuelve `getDownloadURL` (las que guarda la app para fotos y comprobantes) funcionan sin pasar por las reglas.

---

## 6. Seguridad

### ⚠️ Advertencias críticas del piloto

1. **Service Account embebido en el bundle.**
   - `VITE_DRIVE_SA_JSON` se incluye en el build de GitHub Pages. Cualquier usuario puede extraer la clave privada del Service Account.
   - **Esto es aceptable solo para el piloto.** En producción real, las operaciones de Drive deben ir por backend (Cloud Functions) y el SA nunca debe llegar al cliente.
   - El Service Account solo se usa para **backups JSON** en Drive; las imágenes se guardan en Firebase Storage.

2. **Firestore Security Rules por centro, no por módulo.**
   - `firestore.rules` impide leer o escribir datos de un centro que no esté en `users/{uid}.centers`, y solo el administrador cambia roles, centros y permisos. Se pidió explícitamente al agregar el centro de hombres: **no volver a `auth != null`**.
   - Dentro de su centro, cualquier usuario puede escribir por fuera de la interfaz: los permisos por módulo son control de UX.
   - `professionals` es compartida. **Firebase Storage** tampoco separa por centro las fotos y comprobantes (basta ser del personal); los respaldos son solo del administrador (`storage.rules`).

3. **Cloud Functions inactivas.**
   - Las funciones en `functions/src/index.ts` incluyen control de roles, backups automáticos y operaciones de Drive seguras, pero **no se ejecutan** en el piloto.
   - La app no llama a Functions; usa `firebase/drive.ts` directamente.

4. **Config pública de Firebase hardcodeada.**
   - `apps/web/src/firebase/config.ts` tiene valores fallback para las credenciales web de Firebase.
   - Las web API keys son públicas por diseño; la seguridad real viene de Auth + Firestore Rules, no del secreto de la key.

### Secrets necesarios para GitHub Actions

Para que el build de Pages funcione correctamente:

- `VITE_DRIVE_SA_JSON` — **obligatorio** para uploads de Drive.
- `VITE_DRIVE_ROOT_FOLDER_ID` — ID de la carpeta raíz de Drive.
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID` (opcional)

Los `VITE_FIREBASE_*` tienen fallback hardcodeado, por lo que el build no falla si faltan, pero las operaciones reales requieren los valores correctos.

---

## 7. Despliegue y CI/CD

### Deploy activo: GitHub Pages

Archivo: `.github/workflows/pages.yml`

- Se ejecuta en cada push a `main` y por `workflow_dispatch`.
- Pasos:
  1. Checkout.
  2. Setup Node 20 con cache de `apps/web/package-lock.json`.
  3. `npm ci` en `apps/web`.
  4. `npm run build` con las variables de entorno de los secrets.
  5. Subir artefacto `apps/web/dist` a GitHub Pages.
  6. Deploy a Pages.

URL resultante: `https://lojanoe.github.io/MANEJO_CENTRO_AA/`

### CI

Archivo: `.github/workflows/ci.yml`

- Se ejecuta en PR y push a `main`.
- Jobs:
  - `web-build`: instala deps, typecheck, lint (`continue-on-error: true`) y build con valores dummy para las variables de Firebase.
  - `functions-build`: instala deps y compila TypeScript.

### Workflow de Firebase (inactivo)

`.github/workflows/deploy.yml.disabled` contiene el deploy original a Firebase Hosting + Firestore + Functions. **Permanece deshabilitado.** No lo renombres ni lo actives sin coordinar.

### Manual (solo si se reactivara Firebase)

```bash
cd apps/web && npm run build
cd ..
firebase deploy --only hosting,firestore:rules,firestore:indexes,functions
```

**Nota:** El CLI de Firebase no está autenticado en este entorno. Cualquier cambio en `firestore.rules` debe publicarse manualmente en la Consola de Firebase.

---

## 8. Gotchas y notas operativas

- **HashRouter obligatorio.** `apps/web/src/main.tsx` usa `HashRouter` porque GitHub Pages no sirve rutas SPA. No cambiar a `BrowserRouter`.
- **Base de Vite condicional.** `vite.config.ts` usa `base: process.env.GITHUB_ACTIONS ? '/MANEJO_CENTRO_AA/' : '/'`. No modificar sin entender el impacto en Pages.
- **PWA offline.** El service worker se registra con `registerSW({ immediate: true })`. Al perder conexión, la app redirige a `/offline`.
- **Íconos PWA.** Se asumen archivos `icon-192.png`, `icon-512.png` e `icon-512-maskable.png` en `public/`. Para regenerar iconos, ejecutar `node scripts/gen-icons.mjs` en `apps/web/` (ver `CHECKLIST-DEPLOY.md`).
- **Seed de datos demo.** `functions/src/seed.ts` inserta pacientes, pagos, tareas, activityLog y settings. Requiere `GOOGLE_APPLICATION_CREDENTIALS` o ejecutarse dentro del entorno de Cloud Functions.
- **Backup manual.** Desde `Configuración` se puede disparar un backup JSON de Firestore a Drive (ruta `backups/firestore/{fecha}/firestore-export.json`). En las Functions, el backup automático está programado a las 3:00 AM (`America/Guayaquil`).
- **No modificar `.github/workflows/deploy.yml.disabled`.**
- **No implementar sign-up por Functions.** La creación de usuarios es manual o mediante el flujo de administrador en el frontend.
- **Responsive.** La app usa TailwindCSS con breakpoints `sm`, `md`, `lg` y `xl`. El sidebar se colapsa en tablet (`md`) y el menú hamburguesa aparece solo en móvil. Los targets táctiles principales (botones, inputs) tienen al menos 44px de alto.
- **Sidebar: la etiqueta de texto de cada item solo puede ocultarse por el estado `collapsed`.** Un `md:hidden`/`lg:hidden` incondicional en el `<span>` del nombre (`components/layout/Sidebar.tsx`) dejó el menú en solo-iconos en producción durante un tiempo, en todo ancho ≥768px, sin relación con el toggle de colapsar. Si tocas ese componente, no reintroduzcas una clase de visibilidad fija ahí. El estado colapsado persiste en `localStorage` bajo una clave versionada (`sidebarCollapsed.v2` en `AppShell.tsx`); si cambias qué significa ese valor guardado, sube la versión de la clave en vez de reinterpretar la vieja — así nadie hereda un `'1'` de antes con un significado distinto.
- **Ficha unificada.** Desde el listado de pacientes, los roles `admin` y `administrativo` pueden abrir `/patients/:patientId` para ver pagos, historial clínico y visitas en una sola pantalla.

---

## 9. Recursos adicionales

- `README.md` — descripción general (nota: desactualizado, priorizar este archivo).
- `CHECKLIST-DEPLOY.md` — pasos detallados para desplegar a Firebase (inactivo actualmente).
- `firebase.json` — configuración de emuladores y servicios.
- `firestore.indexes.json` — índices compuestos requeridos por las consultas de la app.

