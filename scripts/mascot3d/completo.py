# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
NIDO de fábrica entero, en una sola imagen: para mirar la calidad de cerca.

Pinta las mismas piezas que piezas.py (cuerpo, suéter, manos, gorro, brote, ojos,
mejillas, boca y la luz cosida al suéter) a la vez, con el mismo encuadre.
No es para la app: es para comparar resoluciones y acabados.

Uso: python completo.py salida/ [--px 1440] [--muestras 96] [--nombre nido]
"""
import os

import bpy

import modelo as M
import premium as P
import ropa as R
import mundo as W
import cara as K

OUT = str(M.OUT)
NOMBRE = M.opt("--nombre", "nido")


def main():
    os.makedirs(OUT, exist_ok=True)
    sc = R.estudio()
    bpy.data.objects["pecho"].data.energy = 0.8
    R.POSE.update({-1: "lado", 1: "lado"})
    cuerpo = R.cuerpo(R.LANA)
    cuerpo += P.fuzz(cuerpo, R.LANA)
    antes = set(bpy.data.objects)
    torso, mangas, manos = R.ROPA["sueter"]("#8d9a6b")
    for o in manos:
        if o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)
    del antes
    h = R.manos(R.BRAZO, R.LANA, 0.56)
    P.fuzz(h, R.LANA, length=0.018)
    som, pelo = W.fieltro()
    for q in pelo:
        P.fuzz(som, q[0], length=q[1])
    W.brote("hojas")
    for s in (-1, 1):
        K.vidrio(s, K.OJOS["amber"])
        K.pupila(s)
        K.brillos(s)
    K.mejillas()
    K.boca("sonrisa")
    sc.render.filepath = f"{OUT}/{NOMBRE}.png"
    bpy.ops.render.render(write_still=True)
    print("hecho", NOMBRE, flush=True)


if __name__ == "__main__":
    main()
