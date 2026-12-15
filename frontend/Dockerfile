# CyberWave // frontend (Etapa 12), build în doi pași

# Pasul 1: se construiesc fișierele statice, cu Node
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Vite scrie valoarea în fișiere la build, deci adresa API-ului e argument de build.
# E adresa văzută de BROWSER (de pe calculator), nu http://backend:3001.
ARG VITE_API_URL=http://localhost:3001
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Pasul 2: fișierele sunt servite de nginx (imaginea finală nu conține Node)
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
