<p align="center">
  <img src="docs/assets/logo.png" alt="ReactMeteo Logo" width="200"/>
</p>

# ReactMeteo

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646CFF?style=flat-square&logo=vite)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=flat-square&logo=nodedotjs)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-38B2AC?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.x-000000?style=flat-square&logo=express)](https://expressjs.com/)
[![AWS DynamoDB](https://img.shields.io/badge/AWS_DynamoDB-Required-232F3E?style=flat-square&logo=amazondynamodb)](https://aws.amazon.com/dynamodb/)

**ReactMeteo** es un monorepo moderno que combina un frontend potente con un backend eficiente para ofrecer información meteorológica en tiempo real. 

---

## 🚀 Características

- **Frontend Moderno**: Construido con **React 19**, **Vite** y **Tailwind CSS 4** para una experiencia de usuario fluida y reactiva.
- **Backend Robusto**: API en **Node.js** con **Express** que consume datos precisos de [Open-Meteo](https://open-meteo.com/).
- **Persistencia Inteligente**: Guarda las preferencias del usuario (ciudad y email) utilizando **AWS DynamoDB**.
- **Geolocalización Automática**: Obtiene el pronóstico basado en la búsqueda de ciudades con datos detallados por hora (24h).
- **Arquitectura Monorepo**: Gestión simplificada de dependencias y scripts compartidos.

---

## 📂 Estructura del Proyecto

```text
reactmeteo/
├── apps/
│   ├── frontend/   # SPA React (Vite) - Interfaz de usuario
│   └── backend/    # API Express (Node) - Lógica de negocio y persistencia
├── docs/           # Documentación y activos (logo, guías)
├── openspec/       # Especificaciones de diseño (OpenSpec)
└── package.json    # Workspaces y scripts raíz
```

---

## 🛠️ Requisitos Previos

- **Node.js**: Versión 20 o superior.
- **npm**: Versión 10 o superior.
- **AWS Account**: (Opcional) Necesario solo si deseas utilizar el almacenamiento de preferencias en DynamoDB.

---

## ⚙️ Instalación y Configuración

### 1. Clonar e Instalar dependencias

Desde la raíz del repositorio:

```bash
npm install
```

### 2. Configuración del Backend (`apps/backend`)

Crea el archivo `.env` basado en el ejemplo:

```bash
cp apps/backend/.env.example apps/backend/.env
```

Configura tus credenciales:
```env
AWS_REGION=eu-west-1
AWS_ACCESS_KEY_ID=TU_ACCESS_KEY
AWS_SECRET_ACCESS_KEY=TU_SECRET_KEY
DYNAMO_TABLE=ReactMeteoPreferences
PORT=4000
```
> **Nota**: El endpoint `/weather` funciona sin AWS. DynamoDB solo es necesario para guardar preferencias.

### 3. Configuración del Frontend (`apps/frontend`)

Crea el archivo `.env.local`:

```bash
cp apps/frontend/.env.local.example apps/frontend/.env.local
```

Asegúrate de que apunte a la URL de tu backend:
```env
VITE_API_BASE=http://localhost:4000
```

---

## 🏃 Ejecución en Desarrollo

Puedes arrancar ambos servicios simultáneamente desde la raíz:

```bash
npm run dev
```

O de forma individual:
- **Backend**: `npm run dev:backend` (Disponible en `http://localhost:4000`)
- **Frontend**: `npm run dev:frontend` (Disponible en `http://localhost:5173`)

---

## 📡 API Endpoints

### Weather
- **`GET /weather?city={nombre}`**
  - Devuelve geolocalización y pronóstico horario para las próximas 24 horas.

### User Preferences
- **`POST /preferences`**
  - Guarda las preferencias del usuario.
  - Body: `{ "email": "user@example.com", "city": "Madrid" }`

---

## 📦 Compilación para Producción

```bash
# Construir frontend (genera estáticos en apps/frontend/dist/)
npm run build:frontend

# Construir backend (prepara para ejecución con Node)
npm run build:backend
```

---

## 🤝 Contribuir

Las contribuciones son bienvenidas. Por favor, abre un *issue* o un *pull request* para sugerir cambios.

---

## 📄 Licencia

Este proyecto es de código abierto. Consulta el archivo LICENSE (si existe) para más detalles.
