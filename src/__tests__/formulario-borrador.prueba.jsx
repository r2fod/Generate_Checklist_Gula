// Monta el formulario real con un envío ficticio que la oficina aún puede corregir.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Formulario from "../formulario/Formulario.jsx";
import { ponConexionDePruebas } from "../firestore.js";
import { almacen, fakeDb, fakeFs, setSesion } from "./firestore-simulado.mjs";

const codigo = "PRUEBA1";
almacen.set(`publico/${codigo}`, { eventos: [], avisos: [] });
almacen.set("envios/correccion-ficticia", { codigo, respuestas: {}, eventoDestino: "", version: 1 });
setSesion(false);
// El simulado de sincronización solo tiene escuchas de colección. Aquí basta la lectura inicial.
ponConexionDePruebas({ db: fakeDb, fs: { ...fakeFs, onSnapshot: () => () => {} } });

createRoot(document.getElementById("root")).render(
  <StrictMode><Formulario codigo={codigo} /></StrictMode>,
);
