// =====================================================================
// animaciones.js · Dos ayudas de movimiento, sin librerías
// ---------------------------------------------------------------------
// useAparecer: agrega la clase "visible" cuando el elemento entra a la
//              pantalla (al hacer scroll). El CSS decide cómo aparece.
// useContador: hace que un número suba de 0 hasta su valor (1,4 s).
// Ambas respetan "reducir movimiento": muestran el resultado final directo.
// =====================================================================

import { useEffect, useRef, useState } from 'react'

const prefiereMenosMovimiento = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function useAparecer(margen = '-10% 0px') {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const elemento = ref.current
    if (!elemento) return
    if (prefiereMenosMovimiento()) return setVisible(true)

    // IntersectionObserver avisa cuando el elemento aparece en la pantalla
    const observador = new IntersectionObserver(([entrada]) => {
      if (entrada.isIntersecting) {
        setVisible(true)
        observador.disconnect() // se anima una sola vez
      }
    }, { rootMargin: margen })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [margen])

  return [ref, visible]
}

export function useContador(valorFinal, activo = true, duracion = 1400) {
  const [valor, setValor] = useState(0)

  useEffect(() => {
    if (!activo) return
    if (prefiereMenosMovimiento()) return setValor(valorFinal)

    let marco
    const inicio = performance.now()
    function paso(ahora) {
      const avance = Math.min((ahora - inicio) / duracion, 1)
      const suavizado = 1 - Math.pow(1 - avance, 3) // arranca rápido y frena al final
      setValor(Math.round(valorFinal * suavizado))
      if (avance < 1) marco = requestAnimationFrame(paso)
    }
    marco = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(marco)
  }, [valorFinal, activo, duracion])

  return valor
}
