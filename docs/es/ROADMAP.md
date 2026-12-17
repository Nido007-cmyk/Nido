> **Idioma:** [English](../ROADMAP.md) · Español

# NIDO: Roadmap público

## Visión

Un asistente personal de IA diseñado para vivir en tu dispositivo: privado, local y bajo tu control.

No requiere una cuenta. Las funciones principales no dependen de la nube. Los datos personales se almacenan cifrados en el dispositivo y solo se comparten cuando tú decides utilizar funciones que lo requieren, como la comunicación entre dispositivos o el backup/exportación.

## Dónde estamos

Alpha.

La base funciona: chat de IA en el dispositivo, memoria cifrada, herramientas locales, capacidades offline y comunicación cifrada entre dispositivos.

Las pruebas automatizadas son extensas, pero no sustituyen las pruebas con hardware real. La validación física es una práctica permanente: los flujos principales (chat y herramientas del agente, memoria cifrada, recordatorios y notificaciones, respaldo y recuperación, y Mensajes NIDO entre dos dispositivos, también en modo avión) se prueban en tabletas Galaxy físicas a medida que salen las versiones. La diversidad de dispositivos más amplia es el hueco de validación que queda antes de considerar NIDO listo para una distribución mayor.

Documentamos qué está verificado, qué es experimental, qué está incompleto y qué todavía necesita validación física. Consulta el README y la documentación del proyecto para conocer el estado actual.

## Roadmap

### Ahora: Probando la base

- Validar NIDO en dispositivos Android reales con cada versión
- Mensajes NIDO entre dos dispositivos y mensajería offline: verificado en tabletas físicas, también en modo avión — mantenerlo en la rutina de cada versión
- Recordatorios, memoria cifrada, respaldo y recuperación: verificado en hardware físico — seguir probándolos contra regresiones
- Mejorar confiabilidad y usabilidad basándonos en pruebas reales
- Mantener cada parte de la UI honesta: sin funciones simuladas ni estados falsos de éxito
- Corregir regresiones antes de ampliar las funciones

### Después: Profundizando el producto

- Mejorar la comprensión local del tiempo, contexto y seguimiento
- Primera respuesta más rápida en teléfonos modestos (prompts más cortos, mejor reutilización de la caché del modelo)
- Medir modelos pequeños más nuevos (Qwen3 y otros) en teléfonos reales: calidad, velocidad y batería
- Saludo privado (P2P v4) y P2P v5: activados por defecto desde 0.1.49; confirmarlos en dos teléfonos físicos
- Clave nueva por mensaje + ML-KEM (P2P v5): activado por defecto desde la 0.1.49; probarlo en dos teléfonos
- Compilación reproducible: mantener en verde la comprobación de dos compilaciones en cada versión
- Fortalecer la experiencia NIDO-a-NIDO
- Mensajes de amigo en amigo (0.1.76, experimental): probarlos con tres teléfonos físicos y después una revisión externa de la criptografía nueva
- Práctica de RCP (0.1.76): comprobar el pitido, la voz y el medidor de ritmo por cámara en teléfonos reales
- Borrador para Qwen2.5-7B (0.1.127): medir el cambio de velocidad en un teléfono de 8 GB o más
- Preguntar sobre una foto (0.1.126): medir velocidad, memoria y calidad de LFM2-VL-450M en la Tab A9+
- Dictado con Whisper (0.1.125): medir la velocidad de transcripción y la memoria real en la Tab A9+ en modo avión
- Voz Kokoro y modo conversación (0.1.150): comprobar la voz, el paso a la voz del sistema y una conversación hablada entera en la Tab A9+ en modo avión
- Mapa y brújula (0.1.150): comprobar el GPS, la brújula y su aviso de calibración, los gestos del mapa y el pack de Tucson en la Tab A9+
- Gemma 4 E2B (0.1.150): medir la carga, la velocidad y la memoria en un teléfono con unos 6 GB de RAM
- Rutas sin red (0.1.151): medir en la Tab A9+ cuánto tarda en cargar la red de calles de Tucson y una ruta, y seguir una ruta a pie y otra en coche con los pasos en voz alta
- Descargas en segundo plano (0.1.151): salir de la app durante la descarga de un mapa en la Tab A9+ y comprobar el aviso y que termina
- Continuar mejorando voz e interacción local
- Pulir la experiencia en inglés, español y portugués
- Mejorar accesibilidad y la experiencia del usuario nuevo (0.1.142: cada botón, interruptor y campo se anuncia en TalkBack con su rol, su nombre y si está seleccionado, comprobado en cada cambio; las pantallas se centran en una columna de lectura en tablets y plegables)
- Ampliar las pruebas automatizadas y en dispositivos físicos (evaluación v2: 47 casos en cada cambio desde 0.1.60; después, que la evaluación en el teléfono pase por el mismo camino que el chat)

### Más adelante: Creciendo el ecosistema

- Preparar NIDO para una distribución pública más amplia
- Auditoría de seguridad independiente (solicitarla al Security Lab de OTF tras las pruebas en dos teléfonos; ver [DECISIONS.md](DECISIONS.md) D7)
- Registrarse como desarrollador verificado de Android antes de que Google empiece el despliegue global en enero de 2027 (D6)
- Distribución mediante F-Droid (D8, enmendada por D13: sin Google Play)
- Sitio web dedicado y documentación pública ampliada
- Facilitar las contribuciones de la comunidad open source
- Explorar nuevas capacidades completamente locales sin comprometer la arquitectura offline-first

## Principios que no cambiarán

- Offline primero. Las funciones principales deben funcionar sin conexión a Internet.
- Control del usuario. Tus datos te pertenecen y permanecen bajo tu control.
- Local por defecto. Los datos personales se almacenan cifrados en el dispositivo salvo que tú decidas compartirlos o exportarlos.
- Sin funciones falsas. Si una capacidad no está realmente conectada y funcionando, la interfaz no debe aparentar que lo está.
- Sin cuenta obligatoria. NIDO no debe requerir una cuenta para funcionar.
- Sin modelo de negocio basado en rastreo. NIDO no dependerá de vender o crear perfiles de la actividad de sus usuarios.
- Código abierto. NIDO utiliza licencia MIT y respeta los requisitos de atribución de los proyectos sobre los que se construye.

## Contribuir

NIDO se desarrolla abiertamente y los colaboradores son bienvenidos.

Nos interesa especialmente recibir ayuda en:

- Android y React Native
- IA local e inferencia en el dispositivo
- Privacidad y seguridad de aplicaciones
- Bluetooth y comunicación entre dispositivos
- Accesibilidad y UI/UX
- Pruebas en dispositivos Android reales
- Documentación y traducciones

No necesitas desarrollar una función importante para contribuir. Las pruebas, reportes de bugs, mejoras de documentación y pequeños fixes también son valiosos.

NIDO todavía es software alpha. Si quieres ayudar a construir un asistente personal de IA privado y local-first, eres bienvenido.
