// Catálogo y programas propios. Los ids quedan guardados en el historial: no se renombran.

export const GRUPOS = { // músculo -> nombre, por grupo; `peso` es su parte en el rango global
  piernas: { nombre: 'Piernas', peso: 26, musculos: { cuadriceps: 'Cuádriceps', isquios: 'Isquiotibiales', gluteos: 'Glúteos', gemelos: 'Gemelos', aductores: 'Aductores' } },
  espalda: { nombre: 'Espalda', peso: 20, musculos: { dorsales: 'Dorsales', trapecio: 'Trapecio', lumbar: 'Lumbares' } },
  hombros: { nombre: 'Hombros', peso: 14, musculos: { hombroFrontal: 'Hombro frontal', hombroLateral: 'Hombro lateral', hombroPosterior: 'Hombro posterior' } },
  pecho: { nombre: 'Pecho', peso: 14, musculos: { pecho: 'Pecho' } },
  brazos: { nombre: 'Brazos', peso: 13, musculos: { biceps: 'Bíceps', triceps: 'Tríceps', antebrazo: 'Antebrazos' } },
  core: { nombre: 'Core', peso: 13, musculos: { abdominales: 'Abdominales', oblicuos: 'Oblicuos' } },
};
export const EQUIPOS = { ninguno: 'Sin equipo', mancuernas: 'Mancuernas', barra: 'Barra', maquina: 'Máquina', polea: 'Polea', barraFija: 'Barra fija' };

// ref = [hombre, mujer]: 1RM mediano / peso corporal (estimación propia), ya con la parte `coef`.
const e = (id, nombre, musculo, otros, equipo, coef, ref, guia, manos = 1) => ({
  id, nombre, tipo: ref ? 'reps' : 'tiempo', musculo, otros, equipo, coef, manos,
  ref: ref && { h: ref[0], m: ref[1] }, guia,
});

export const EJERCICIOS = [
  // Sin equipo
  e('sentadilla', 'Sentadilla sin peso', 'cuadriceps', ['gluteos'], 'ninguno', 0.7, [1.4, 1.28], [
    'Párate con los pies al ancho de los hombros.', 'Baja llevando la cadera atrás hasta que el muslo quede paralelo al piso.', 'Sube empujando con toda la planta del pie.']),
  e('zancada', 'Zancadas', 'cuadriceps', ['gluteos', 'isquios'], 'ninguno', 0.65, [1.08, 0.97], [
    'De pie, da un paso largo hacia adelante.', 'Baja hasta que la rodilla de atrás casi toque el piso.', 'Regresa empujando con la pierna de adelante y alterna.']),
  e('sentadilla-bulgara', 'Sentadilla búlgara', 'cuadriceps', ['gluteos'], 'ninguno', 0.75, [1.1, 1.05], [
    'Apoya el empeine de atrás en una silla firme.', 'Baja recto doblando la rodilla de adelante.', 'Sube sin impulsarte y completa las dos piernas.']),
  e('sentadilla-pared', 'Sentadilla isométrica en pared', 'cuadriceps', ['gluteos'], 'ninguno', 0, null, [
    'Apoya la espalda en la pared con los pies adelantados.', 'Baja hasta que las rodillas formen un ángulo recto.', 'Mantén la posición respirando con calma.']),
  e('curl-nordico', 'Curl nórdico', 'isquios', ['gluteos'], 'ninguno', 0.6, [0.72, 0.66], [
    'De rodillas, asegura los tobillos bajo un mueble pesado.', 'Déjate caer despacio con el cuerpo recto de rodillas a cabeza.', 'Frena con las manos y regresa con ayuda de los brazos.']),
  e('curl-femoral-deslizante', 'Curl femoral con toalla', 'isquios', ['gluteos'], 'ninguno', 0.45, [0.63, 0.6], [
    'Acostado, apoya los talones sobre una toalla en piso liso.', 'Levanta la cadera y desliza los talones hasta estirar las piernas.', 'Recógelos sin dejar caer la cadera.']),
  e('puente-gluteos', 'Puente de glúteos', 'gluteos', ['isquios'], 'ninguno', 0.45, [0.9, 0.9], [
    'Acostado boca arriba, dobla las rodillas con los pies apoyados.', 'Sube la cadera apretando los glúteos.', 'Pausa un segundo arriba y baja controlado.']),
  e('puente-una-pierna', 'Puente de glúteos a una pierna', 'gluteos', ['isquios'], 'ninguno', 0.55, [0.82, 0.82], [
    'Acostado, apoya un pie y estira la otra pierna.', 'Sube la cadera sin que se incline hacia un lado.', 'Baja despacio y completa ambos lados.']),
  e('patada-gluteo', 'Patada de glúteo', 'gluteos', ['isquios'], 'ninguno', 0.25, [0.45, 0.46], [
    'En cuatro apoyos, con las manos bajo los hombros.', 'Empuja un pie hacia el techo con la rodilla doblada.', 'Baja sin arquear la espalda y cambia de lado.']),
  e('elevacion-talones', 'Elevación de talones', 'gemelos', [], 'ninguno', 0.9, [1.8, 1.7], [
    'Párate en el borde de un escalón con apoyo para las manos.', 'Sube lo más alto que puedas sobre las puntas.', 'Baja hasta sentir el estiramiento.']),
  e('elevacion-talon-una-pierna', 'Elevación de talón a una pierna', 'gemelos', [], 'ninguno', 1, [1.6, 1.5], [
    'En un escalón, cruza un pie detrás del otro tobillo.', 'Sube sobre la punta del pie de apoyo.', 'Baja lento y luego cambia de pierna.']),
  e('sentadilla-cosaco', 'Sentadilla cosaca', 'aductores', ['cuadriceps', 'gluteos'], 'ninguno', 0.65, [0.91, 0.86], [
    'Abre los pies bastante más que los hombros.', 'Desplaza el peso a un lado y baja, con la otra pierna estirada.', 'Vuelve al centro y ve al otro lado.']),
  e('aductor-acostado', 'Elevación de aductor acostado', 'aductores', [], 'ninguno', 0.15, [0.25, 0.25], [
    'Acostado de lado, cruza la pierna de arriba por delante.', 'Levanta la pierna de abajo estirada.', 'Baja despacio sin tocar el piso entre repeticiones.']),
  e('plancha-copenhague', 'Plancha Copenhague', 'aductores', ['oblicuos'], 'ninguno', 0, null, [
    'De lado, apoya la pierna de arriba sobre una silla y el antebrazo en el piso.', 'Levanta la cadera hasta alinear el cuerpo.', 'Mantén y repite del otro lado.']),
  e('remo-mesa', 'Remo bajo una mesa', 'dorsales', ['biceps', 'trapecio'], 'ninguno', 0.55, [0.77, 0.7], [
    'Acuéstate bajo una mesa firme y toma el borde.', 'Lleva el pecho hacia la mesa juntando los omóplatos.', 'Baja estirando los brazos por completo.']),
  e('jalon-toalla', 'Jalón en el piso con toalla', 'dorsales', ['trapecio'], 'ninguno', 0.2, [0.33, 0.31], [
    'Boca abajo, estira los brazos sosteniendo una toalla tensa.', 'Jala la toalla hacia la nuca bajando los codos a las costillas.', 'Vuelve a estirar sin apoyar los brazos.']),
  e('elevacion-y-suelo', 'Elevación en Y boca abajo', 'trapecio', ['hombroPosterior'], 'ninguno', 0.05, [0.085, 0.08], [
    'Boca abajo, estira los brazos en forma de Y.', 'Elévalos con los pulgares hacia arriba.', 'Sostén un instante y baja suave.']),
  e('superman', 'Superman', 'lumbar', ['gluteos'], 'ninguno', 0.25, [0.42, 0.4], [
    'Boca abajo con brazos y piernas estirados.', 'Levanta a la vez pecho y muslos unos centímetros.', 'Baja controlado, mirando siempre al piso.']),
  e('extension-lumbar-suelo', 'Extensión lumbar en el piso', 'lumbar', ['gluteos'], 'ninguno', 0.35, [0.56, 0.54], [
    'Boca abajo, coloca las manos detrás de la cabeza.', 'Despega el pecho del piso usando la zona baja de la espalda.', 'Baja despacio.']),
  e('flexion', 'Flexiones', 'pecho', ['triceps', 'hombroFrontal'], 'ninguno', 0.64, [1.11, 0.85], [
    'Manos algo más abiertas que los hombros, cuerpo recto.', 'Baja hasta que el pecho quede cerca del piso.', 'Empuja hasta estirar los brazos sin hundir la cadera.']),
  e('flexion-inclinada', 'Flexiones inclinadas', 'pecho', ['triceps'], 'ninguno', 0.5, [1.0, 0.8], [
    'Apoya las manos en una mesa o banca firme.', 'Acerca el pecho al borde con el cuerpo en línea.', 'Empuja para volver.']),
  e('flexion-diamante', 'Flexiones diamante', 'triceps', ['pecho'], 'ninguno', 0.64, [0.94, 0.77], [
    'Junta las manos bajo el pecho formando un rombo.', 'Baja con los codos pegados al cuerpo.', 'Sube estirando los codos por completo.']),
  e('fondos-banco', 'Fondos en banco', 'triceps', ['pecho', 'hombroFrontal'], 'ninguno', 0.4, [0.67, 0.56], [
    'Apoya las manos en el borde de una banca detrás de ti.', 'Baja la cadera doblando los codos hacia atrás.', 'Empuja hasta estirar los brazos.']),
  e('flexion-pica', 'Flexiones en pica', 'hombroFrontal', ['triceps', 'hombroLateral'], 'ninguno', 0.55, [0.77, 0.68], [
    'Desde una flexión, sube la cadera formando una V invertida.', 'Baja la cabeza por delante de las manos.', 'Empuja hasta volver a la V.']),
  e('flexion-pino', 'Flexiones de pino en pared', 'hombroFrontal', ['triceps', 'trapecio'], 'ninguno', 0.9, [1.08, 0.95], [
    'Sube a la parada de manos con los pies en la pared.', 'Baja la cabeza hasta cerca del piso con el abdomen firme.', 'Empuja hasta estirar los brazos.']),
  e('elevacion-lateral-pared', 'Empuje lateral contra la pared', 'hombroLateral', ['trapecio'], 'ninguno', 0.2, [0.3, 0.28], [
    'Ponte de costado a un paso de la pared y apoya el antebrazo.', 'Inclínate y empuja la pared con el brazo hasta enderezarte.', 'Regresa lento y cambia de lado.']),
  e('elevacion-t-suelo', 'Elevación en T boca abajo', 'hombroPosterior', ['trapecio'], 'ninguno', 0.05, [0.08, 0.075], [
    'Boca abajo, abre los brazos en forma de T.', 'Elévalos juntando los omóplatos.', 'Baja despacio sin apoyar del todo.']),
  e('curl-mesa', 'Remo supino para bíceps', 'biceps', ['dorsales'], 'ninguno', 0.55, [0.73, 0.66], [
    'Bajo una mesa firme, toma el borde con las palmas hacia ti.', 'Sube doblando los codos y llevando la frente a las manos.', 'Baja hasta estirar los brazos.']),
  e('flexion-munecas', 'Flexiones de muñeca en el piso', 'antebrazo', [], 'ninguno', 0.3, [0.45, 0.4], [
    'De rodillas, apoya las palmas en el piso.', 'Levanta las palmas quedando sobre los dedos.', 'Baja suave sin rebotar.']),
  e('crunch', 'Abdominales (crunch)', 'abdominales', [], 'ninguno', 0.3, [0.6, 0.55], [
    'Boca arriba con las rodillas dobladas.', 'Despega los hombros acercando las costillas a la cadera.', 'Baja sin jalar el cuello.']),
  e('elevacion-piernas', 'Elevación de piernas acostado', 'abdominales', [], 'ninguno', 0.35, [0.56, 0.51], [
    'Boca arriba, manos bajo la cadera y piernas estiradas.', 'Súbelas hasta apuntar al techo.', 'Bájalas lento sin despegar la zona lumbar.']),
  e('plancha', 'Plancha', 'abdominales', ['lumbar'], 'ninguno', 0, null, [
    'Apoya antebrazos y puntas de los pies.', 'Aprieta abdomen y glúteos con el cuerpo recto.', 'Sostén sin contener la respiración.']),
  e('giro-ruso', 'Giro ruso', 'oblicuos', ['abdominales'], 'ninguno', 0.25, [0.5, 0.46], [
    'Sentado, inclina el torso atrás con las rodillas dobladas.', 'Gira llevando las manos a un lado de la cadera.', 'Alterna de lado a lado.']),
  e('bicicleta', 'Abdominales bicicleta', 'oblicuos', ['abdominales'], 'ninguno', 0.25, [0.5, 0.46], [
    'Boca arriba, manos en la nuca y piernas en el aire.', 'Acerca un codo a la rodilla contraria mientras estiras la otra pierna.', 'Cambia de lado sin apurarte.']),
  e('plancha-lateral', 'Plancha lateral', 'oblicuos', ['abdominales'], 'ninguno', 0, null, [
    'De lado, apoya un antebrazo y los pies.', 'Sube la cadera hasta quedar en línea recta.', 'Sostén y repite del otro lado.']),

  // Barra fija
  e('dominada', 'Dominadas', 'dorsales', ['biceps', 'trapecio'], 'barraFija', 1, [1.25, 0.95], [
    'Cuélgate con las palmas hacia adelante.', 'Sube llevando los codos a las costillas hasta pasar la barra con el mentón.', 'Baja hasta estirar los brazos.']),
  e('dominada-supina', 'Dominadas supinas', 'biceps', ['dorsales'], 'barraFija', 1, [1.3, 1.0], [
    'Cuélgate con las palmas hacia ti.', 'Sube sin balancearte hasta pasar la barra con el mentón.', 'Desciende controlado.']),
  e('remo-invertido', 'Remo invertido', 'dorsales', ['trapecio', 'biceps'], 'barraFija', 0.6, [0.88, 0.78], [
    'Colócate bajo una barra a la altura de la cintura.', 'Con el cuerpo recto, lleva el pecho a la barra.', 'Baja hasta estirar los brazos.']),
  e('fondos-paralelas', 'Fondos en paralelas', 'pecho', ['triceps', 'hombroFrontal'], 'barraFija', 0.95, [1.33, 1.08], [
    'Sostente en las paralelas con los brazos estirados.', 'Baja inclinando un poco el torso hasta que los codos formen un ángulo recto.', 'Empuja hasta arriba.']),
  e('elevacion-rodillas-colgado', 'Elevación de rodillas colgado', 'abdominales', ['oblicuos', 'antebrazo'], 'barraFija', 0.4, [0.6, 0.53], [
    'Cuélgate de la barra sin balanceo.', 'Sube las rodillas hacia el pecho enrollando la cadera.', 'Baja despacio.']),
  e('colgado', 'Colgado en barra', 'antebrazo', ['dorsales'], 'barraFija', 0, null, [
    'Toma la barra con las manos al ancho de los hombros.', 'Cuélgate con los brazos estirados y los hombros activos.', 'Aguanta el tiempo indicado.']),

  // Barra
  e('press-banca', 'Press de banca', 'pecho', ['triceps', 'hombroFrontal'], 'barra', 0, [1.0, 0.6], [
    'Acostado, toma la barra algo más abierto que los hombros.', 'Bájala al centro del pecho con los pies firmes.', 'Empuja hasta estirar los brazos.']),
  e('press-cerrado', 'Press de banca cerrado', 'triceps', ['pecho'], 'barra', 0, [0.85, 0.5], [
    'En la banca, toma la barra al ancho de los hombros.', 'Bájala con los codos cerca del cuerpo.', 'Empuja hasta bloquear los codos.']),
  e('sentadilla-barra', 'Sentadilla con barra', 'cuadriceps', ['gluteos', 'lumbar'], 'barra', 0, [1.3, 0.95], [
    'Apoya la barra sobre la parte alta de la espalda.', 'Baja con el pecho arriba hasta al menos la paralela.', 'Sube empujando el piso.']),
  e('peso-muerto', 'Peso muerto', 'lumbar', ['gluteos', 'isquios', 'trapecio'], 'barra', 0, [1.6, 1.15], [
    'Pies bajo la barra, agárrala con la espalda recta.', 'Empuja con las piernas manteniendo la barra pegada.', 'Termina de pie y baja por el mismo camino.']),
  e('peso-muerto-rumano', 'Peso muerto rumano', 'isquios', ['gluteos', 'lumbar'], 'barra', 0, [1.3, 0.95], [
    'De pie con la barra, rodillas apenas dobladas.', 'Lleva la cadera atrás bajando la barra por los muslos.', 'Sube apretando los glúteos.']),
  e('hip-thrust', 'Empuje de cadera (hip thrust)', 'gluteos', ['isquios'], 'barra', 0, [1.6, 1.4], [
    'Apoya la espalda alta en una banca y la barra sobre la cadera.', 'Sube la cadera hasta alinear el torso con los muslos.', 'Baja sin arquear la espalda.']),
  e('press-militar', 'Press militar', 'hombroFrontal', ['triceps', 'hombroLateral'], 'barra', 0, [0.6, 0.38], [
    'De pie, barra a la altura de las clavículas.', 'Empújala sobre la cabeza con abdomen y glúteos firmes.', 'Bájala controlada al pecho.']),
  e('remo-barra', 'Remo con barra', 'dorsales', ['trapecio', 'biceps'], 'barra', 0, [0.85, 0.55], [
    'Inclina el torso con la espalda recta y la barra colgando.', 'Jala hacia el ombligo llevando los codos atrás.', 'Baja hasta estirar los brazos.']),
  e('encogimiento-barra', 'Encogimientos con barra', 'trapecio', ['antebrazo'], 'barra', 0, [1.3, 0.8], [
    'De pie, sostén la barra con los brazos estirados.', 'Sube los hombros hacia las orejas.', 'Pausa y baja sin girarlos.']),
  e('curl-barra', 'Curl con barra', 'biceps', ['antebrazo'], 'barra', 0, [0.5, 0.28], [
    'De pie, toma la barra con las palmas al frente.', 'Dobla los codos sin moverlos del costado.', 'Baja hasta estirar sin soltar la tensión.']),
  e('curl-muneca-barra', 'Curl de muñeca con barra', 'antebrazo', [], 'barra', 0, [0.4, 0.22], [
    'Sentado, apoya los antebrazos en los muslos con las palmas arriba.', 'Sube la barra moviendo solo las muñecas.', 'Baja lento.']),

  // Mancuernas
  e('press-mancuernas', 'Press de banca con mancuernas', 'pecho', ['triceps', 'hombroFrontal'], 'mancuernas', 0, [0.4, 0.22], [
    'Acostado, sostén una mancuerna en cada mano sobre el pecho.', 'Baja abriendo los codos a unos 45 grados.', 'Empuja juntándolas arriba.'], 2),
  e('press-inclinado-mancuernas', 'Press inclinado con mancuernas', 'pecho', ['hombroFrontal', 'triceps'], 'mancuernas', 0, [0.35, 0.19], [
    'Recuéstate en una banca inclinada unos 30 grados.', 'Baja las mancuernas a los lados del pecho alto.', 'Empuja hacia arriba.'], 2),
  e('press-hombro-mancuernas', 'Press de hombro con mancuernas', 'hombroFrontal', ['triceps', 'hombroLateral'], 'mancuernas', 0, [0.28, 0.15], [
    'Sentado o de pie, mancuernas a la altura de las orejas.', 'Empuja hasta estirar los brazos.', 'Baja controlado.'], 2),
  e('elevaciones-laterales', 'Elevaciones laterales', 'hombroLateral', ['trapecio'], 'mancuernas', 0, [0.13, 0.08], [
    'De pie con una mancuerna en cada mano.', 'Súbelas a los lados hasta la altura de los hombros.', 'Baja despacio sin balancearte.'], 2),
  e('pajaros', 'Pájaros con mancuernas', 'hombroPosterior', ['trapecio'], 'mancuernas', 0, [0.12, 0.07], [
    'Inclina el torso casi paralelo al piso.', 'Abre los brazos a los lados con los codos suaves.', 'Baja sin impulso.'], 2),
  e('curl-mancuernas', 'Curl con mancuernas', 'biceps', ['antebrazo'], 'mancuernas', 0, [0.22, 0.12], [
    'De pie, brazos a los lados con las palmas al frente.', 'Sube las mancuernas sin mover los codos.', 'Baja por completo.'], 2),
  e('curl-martillo', 'Curl martillo', 'biceps', ['antebrazo'], 'mancuernas', 0, [0.25, 0.14], [
    'Sostén las mancuernas con las palmas enfrentadas.', 'Dobla los codos sin girar las muñecas.', 'Desciende controlado.'], 2),
  e('extension-triceps-mancuerna', 'Extensión de tríceps sobre la cabeza', 'triceps', [], 'mancuernas', 0, [0.35, 0.2], [
    'Sujeta una mancuerna con ambas manos sobre la cabeza.', 'Bájala por detrás doblando solo los codos.', 'Estira los brazos.']),
  e('remo-mancuerna', 'Remo con mancuerna a una mano', 'dorsales', ['trapecio', 'biceps'], 'mancuernas', 0, [0.55, 0.32], [
    'Apoya una mano y una rodilla en la banca.', 'Lleva la mancuerna hacia la cadera.', 'Baja estirando el brazo y luego cambia de lado.']),
  e('encogimiento-mancuernas', 'Encogimientos con mancuernas', 'trapecio', ['antebrazo'], 'mancuernas', 0, [0.55, 0.32], [
    'De pie, una mancuerna en cada mano.', 'Eleva los hombros lo más alto posible.', 'Baja lentamente.'], 2),
  e('sentadilla-goblet', 'Sentadilla goblet', 'cuadriceps', ['gluteos', 'aductores'], 'mancuernas', 0, [0.55, 0.4], [
    'Sostén una mancuerna contra el pecho.', 'Baja entre las piernas con la espalda recta.', 'Sube sin juntar las rodillas.']),
  e('zancada-mancuernas', 'Zancadas con mancuernas', 'gluteos', ['cuadriceps', 'isquios'], 'mancuernas', 0.65, [1.25, 0.95], [
    'Con una mancuerna en cada mano, da un paso largo.', 'Baja hasta casi tocar el piso con la rodilla trasera.', 'Regresa y alterna.'], 2),
  e('rumano-mancuernas', 'Peso muerto rumano con mancuernas', 'isquios', ['gluteos', 'lumbar'], 'mancuernas', 0, [0.55, 0.4], [
    'De pie, mancuernas delante de los muslos.', 'Lleva la cadera atrás con la espalda recta.', 'Sube empujando la cadera al frente.'], 2),
  e('curl-muneca-mancuerna', 'Curl de muñeca con mancuerna', 'antebrazo', [], 'mancuernas', 0, [0.18, 0.1], [
    'Apoya el antebrazo en el muslo con la palma arriba.', 'Sube la mancuerna solo con la muñeca.', 'Baja despacio y cambia de mano.']),
  e('inclinacion-lateral', 'Inclinación lateral con mancuerna', 'oblicuos', ['lumbar'], 'mancuernas', 0, [0.45, 0.28], [
    'De pie con una mancuerna en una mano.', 'Inclínate hacia ese lado sin girar el torso.', 'Vuelve a la vertical y completa ambos lados.']),

  // Máquina
  e('prensa', 'Prensa de piernas', 'cuadriceps', ['gluteos'], 'maquina', 0, [2.3, 1.7], [
    'Apoya la espalda y coloca los pies al ancho de la cadera.', 'Baja la plataforma sin despegar la cadera.', 'Empuja sin bloquear las rodillas.']),
  e('extension-cuadriceps', 'Extensión de cuádriceps', 'cuadriceps', [], 'maquina', 0, [0.9, 0.65], [
    'Siéntate con las rodillas alineadas al eje de la máquina.', 'Estira las piernas.', 'Baja frenando el peso.']),
  e('curl-femoral', 'Curl femoral en máquina', 'isquios', ['gemelos'], 'maquina', 0, [0.65, 0.45], [
    'Ajusta el rodillo encima de los talones.', 'Dobla las rodillas llevando los talones a los glúteos.', 'Regresa lento.']),
  e('gemelos-maquina', 'Gemelos en máquina', 'gemelos', [], 'maquina', 0, [1.4, 1.0], [
    'Apoya los hombros y las puntas de los pies.', 'Sube los talones al máximo.', 'Baja hasta estirar bien.']),
  e('aductor-maquina', 'Máquina de aductores', 'aductores', [], 'maquina', 0, [1.0, 0.8], [
    'Siéntate con las almohadillas por dentro de las rodillas.', 'Junta las piernas apretando.', 'Ábrelas despacio.']),
  e('press-pecho-maquina', 'Press de pecho en máquina', 'pecho', ['triceps'], 'maquina', 0, [0.9, 0.5], [
    'Ajusta el asiento para que las manijas queden a la altura del pecho.', 'Empuja hasta casi estirar los codos.', 'Vuelve con control.']),
  e('contractora', 'Contractora de pecho', 'pecho', ['hombroFrontal'], 'maquina', 0, [0.75, 0.45], [
    'Siéntate con la espalda pegada al respaldo.', 'Junta los brazos frente al pecho.', 'Ábrelos sin pasar la línea de los hombros.']),
  e('pajaros-maquina', 'Pájaros en máquina', 'hombroPosterior', ['trapecio'], 'maquina', 0, [0.5, 0.3], [
    'Siéntate mirando el respaldo de la contractora.', 'Abre los brazos hacia atrás.', 'Regresa despacio.']),
  e('hiperextension', 'Hiperextensión en banco', 'lumbar', ['gluteos', 'isquios'], 'maquina', 0.5, [0.9, 0.8], [
    'Apoya la cadera en la almohadilla y asegura los pies.', 'Baja el torso con la espalda recta.', 'Sube solo hasta alinear el cuerpo.']),

  // Polea
  e('jalon-pecho', 'Jalón al pecho', 'dorsales', ['biceps', 'trapecio'], 'polea', 0, [0.85, 0.55], [
    'Siéntate con los muslos sujetos y toma la barra ancha.', 'Jálala hasta la parte alta del pecho.', 'Súbela controlando hasta estirar.']),
  e('remo-polea', 'Remo sentado en polea', 'dorsales', ['trapecio', 'biceps'], 'polea', 0, [0.85, 0.55], [
    'Siéntate con las rodillas algo dobladas y el torso erguido.', 'Lleva el agarre al abdomen.', 'Estira los brazos sin encorvarte.']),
  e('face-pull', 'Jalón a la cara', 'hombroPosterior', ['trapecio'], 'polea', 0, [0.4, 0.25], [
    'Coloca la cuerda a la altura de la cara.', 'Jala hacia la frente separando las manos, con los codos altos.', 'Regresa lento.']),
  e('triceps-polea', 'Extensión de tríceps en polea', 'triceps', [], 'polea', 0, [0.45, 0.28], [
    'De pie frente a la polea alta, codos pegados al cuerpo.', 'Empuja hacia abajo hasta estirar los brazos.', 'Sube sin mover los codos.']),
  e('crunch-polea', 'Crunch en polea', 'abdominales', [], 'polea', 0, [0.7, 0.5], [
    'De rodillas, sostén la cuerda junto a la cabeza.', 'Enrolla el torso llevando los codos a los muslos.', 'Sube sin usar la cadera.']),
  e('lenador-polea', 'Leñador en polea', 'oblicuos', ['abdominales'], 'polea', 0, [0.35, 0.22], [
    'De costado a la polea alta, toma el agarre con ambas manos.', 'Jala en diagonal hacia la cadera contraria girando el torso.', 'Regresa despacio y cambia de lado.']),
];

// Filas: [ejercicio, series, objetivo, descanso]
const r = (nombre, ...filas) => ({ nombre, ejercicios: filas.map(([ej, series, objetivo, descanso]) => ({ ej, series, objetivo, descanso })) });

export const PROGRAMAS = [
  {
    id: 'arranque-en-casa', nombre: 'Arranque en casa', equipo: 'casa', foto: 'casa1', semanas: 4, dias: [0, 3],
    descripcion: 'Dos días de cuerpo completo sin equipo para agarrar el hábito.',
    rutinas: [
      r('Cuerpo completo A', ['sentadilla', 3, 15, 60], ['flexion-inclinada', 3, 10, 60], ['puente-gluteos', 3, 15, 60], ['remo-mesa', 3, 8, 75], ['plancha', 3, 30, 45]),
      r('Cuerpo completo B', ['zancada', 3, 12, 60], ['flexion', 3, 8, 75], ['superman', 3, 12, 45], ['jalon-toalla', 3, 12, 45], ['crunch', 3, 15, 45]),
    ],
  },
  {
    id: 'casa-fuerte', nombre: 'Casa fuerte', equipo: 'casa', foto: 'casa2', semanas: 4, dias: [0, 2, 4],
    descripcion: 'Tres días sin equipo: piernas, empuje y espalda con core.',
    rutinas: [
      r('Piernas', ['sentadilla-bulgara', 3, 10, 90], ['zancada', 3, 16, 60], ['puente-una-pierna', 3, 12, 60], ['sentadilla-cosaco', 3, 10, 60], ['elevacion-talon-una-pierna', 3, 15, 45]),
      r('Empuje', ['flexion', 4, 12, 75], ['flexion-pica', 3, 8, 90], ['flexion-diamante', 3, 8, 75], ['fondos-banco', 3, 12, 60], ['plancha-lateral', 3, 30, 45]),
      r('Espalda y core', ['remo-mesa', 4, 10, 90], ['jalon-toalla', 3, 15, 45], ['elevacion-y-suelo', 3, 12, 45], ['curl-mesa', 3, 8, 75], ['bicicleta', 3, 20, 45]),
    ],
  },
  {
    id: 'mancuernas-total', nombre: 'Mancuernas al completo', equipo: 'mancuernas', foto: 'mancuernas', semanas: 4, dias: [0, 2, 4],
    descripcion: 'Tres días de cuerpo completo con un par de mancuernas.',
    rutinas: [
      r('Día A', ['sentadilla-goblet', 4, 10, 90], ['press-mancuernas', 3, 10, 90], ['remo-mancuerna', 3, 10, 75], ['elevaciones-laterales', 3, 12, 60], ['curl-mancuernas', 3, 12, 60], ['crunch', 3, 20, 45]),
      r('Día B', ['rumano-mancuernas', 4, 10, 90], ['press-hombro-mancuernas', 3, 10, 90], ['zancada-mancuernas', 3, 12, 75], ['pajaros', 3, 15, 60], ['extension-triceps-mancuerna', 3, 12, 60], ['giro-ruso', 3, 20, 45]),
      r('Día C', ['zancada-mancuernas', 3, 10, 90], ['press-inclinado-mancuernas', 3, 10, 90], ['remo-mancuerna', 3, 12, 75], ['encogimiento-mancuernas', 3, 12, 60], ['curl-martillo', 3, 10, 60], ['inclinacion-lateral', 3, 15, 45]),
    ],
  },
  {
    id: 'base-de-hierro', nombre: 'Base de hierro', equipo: 'gimnasio', foto: 'gimnasio', semanas: 4, dias: [0, 2, 4],
    descripcion: 'Cuerpo completo tres días, centrado en los básicos con barra.',
    rutinas: [
      r('Sentadilla', ['sentadilla-barra', 4, 6, 150], ['press-banca', 4, 8, 120], ['jalon-pecho', 3, 10, 90], ['curl-femoral', 3, 12, 75], ['plancha', 3, 40, 60]),
      r('Peso muerto', ['peso-muerto', 3, 5, 180], ['press-militar', 4, 8, 120], ['remo-polea', 3, 10, 90], ['prensa', 3, 12, 90], ['crunch-polea', 3, 15, 60]),
      r('Banca', ['press-banca', 4, 6, 150], ['prensa', 3, 10, 120], ['remo-barra', 3, 8, 120], ['elevaciones-laterales', 3, 15, 60], ['curl-barra', 3, 10, 60], ['triceps-polea', 3, 12, 60]),
    ],
  },
  {
    id: 'torso-y-pierna', nombre: 'Torso y pierna', equipo: 'gimnasio', foto: 'espalda', semanas: 4, dias: [0, 1, 3, 4],
    descripcion: 'Cuatro días alternando tren superior e inferior.',
    rutinas: [
      r('Torso pesado', ['press-banca', 4, 6, 150], ['remo-barra', 4, 8, 120], ['press-militar', 3, 8, 120], ['jalon-pecho', 3, 10, 90], ['curl-barra', 3, 10, 60], ['press-cerrado', 3, 10, 90]),
      r('Pierna pesada', ['sentadilla-barra', 4, 6, 180], ['peso-muerto-rumano', 3, 8, 120], ['prensa', 3, 10, 120], ['gemelos-maquina', 4, 12, 60], ['crunch-polea', 3, 12, 60]),
      r('Torso volumen', ['press-inclinado-mancuernas', 3, 10, 90], ['remo-polea', 3, 12, 90], ['contractora', 3, 12, 60], ['elevaciones-laterales', 4, 15, 60], ['face-pull', 3, 15, 60], ['curl-martillo', 3, 12, 60], ['triceps-polea', 3, 12, 60]),
      r('Pierna volumen', ['hip-thrust', 4, 10, 120], ['extension-cuadriceps', 3, 15, 60], ['curl-femoral', 3, 12, 75], ['aductor-maquina', 3, 15, 60], ['hiperextension', 3, 12, 75]),
    ],
  },
  {
    id: 'triple-division', nombre: 'Triple división', equipo: 'gimnasio', foto: 'brazos', semanas: 4, dias: [0, 1, 2, 3, 4, 5],
    descripcion: 'Empuje, tirón y pierna dos veces por semana. Para quien ya entrena seguido.',
    rutinas: [
      r('Empuje A', ['press-banca', 4, 6, 150], ['press-hombro-mancuernas', 3, 10, 90], ['contractora', 3, 12, 60], ['elevaciones-laterales', 3, 15, 60], ['triceps-polea', 3, 12, 60]),
      r('Tirón A', ['peso-muerto', 3, 5, 180], ['jalon-pecho', 4, 10, 90], ['remo-polea', 3, 10, 90], ['face-pull', 3, 15, 60], ['curl-barra', 3, 10, 60]),
      r('Pierna A', ['sentadilla-barra', 4, 6, 180], ['peso-muerto-rumano', 3, 10, 120], ['extension-cuadriceps', 3, 12, 60], ['gemelos-maquina', 4, 15, 60], ['crunch-polea', 3, 15, 60]),
      r('Empuje B', ['press-militar', 4, 8, 120], ['press-inclinado-mancuernas', 3, 10, 90], ['press-pecho-maquina', 3, 12, 90], ['extension-triceps-mancuerna', 3, 12, 60], ['elevaciones-laterales', 3, 15, 60]),
      r('Tirón B', ['remo-barra', 4, 8, 120], ['dominada', 3, 8, 120], ['pajaros-maquina', 3, 15, 60], ['encogimiento-barra', 3, 12, 60], ['curl-martillo', 3, 12, 60], ['curl-muneca-barra', 3, 15, 45]),
      r('Pierna B', ['prensa', 4, 10, 120], ['hip-thrust', 3, 10, 120], ['curl-femoral', 3, 12, 75], ['aductor-maquina', 3, 15, 60], ['lenador-polea', 3, 12, 45]),
    ],
  },
];
