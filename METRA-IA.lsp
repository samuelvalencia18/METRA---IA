; METRA-IA - preparar registros de medicion en metros
(defun metra-num (msg / v)
  (setq v (getreal msg))
  (if (and v (>= v 0.0)) v nil))
(defun metra-str (x) (rtos x 2 8))
(defun c:METRA (/ sel ent ref tipo cod niv a b c p s)
  (setq sel (entsel "\nSeleccione un elemento fisico en Model: "))
  (if sel
    (progn
      (setq ent (entget (car sel)) ref (cdr (assoc 5 ent)))
      (initget "COLUMNA ZAPATA VIGA LOSA MURO PISO PUERTA VENTANA MAMPARA TARRAJEO ACERO EXCAVACION CONTRAZOCALO")
      (setq tipo (getkword "\nTipo [COLUMNA/ZAPATA/VIGA/LOSA/MURO/PISO/PUERTA/VENTANA/MAMPARA/TARRAJEO/ACERO/EXCAVACION/CONTRAZOCALO]: "))
      (if tipo
        (progn
          (setq cod (getstring "\nCodigo sin espacios: ") niv (getstring "\nNivel sin espacios: ") b 0.0 c 0.0)
          (cond
            ((member tipo '("PISO" "CONTRAZOCALO"))
              (setq a (metra-num (if (= tipo "PISO") "\nArea neta m2: " "\nLongitud neta m: "))))
            ((= tipo "ACERO") (setq a (metra-num "\nLongitud desarrollada m: ") b (metra-num "\nDiametro mm: ")))
            ((member tipo '("PUERTA" "VENTANA" "MAMPARA")) (setq a (metra-num "\nAncho m: ") b (metra-num "\nAltura m: ")))
            ((= tipo "LOSA") (setq a (metra-num "\nArea efectiva de concreto m2: ") b (metra-num "\nEspesor m: ")))
            ((member tipo '("MURO" "TARRAJEO")) (setq a (metra-num "\nLongitud m: ") b (metra-num "\nAltura efectiva m: ") c (metra-num "\nDescuento de vanos m2 (0 si ninguno): ")))
            (T (setq a (metra-num "\nDimension neta 1 m: ") b (metra-num "\nDimension neta 2 m: ") c (metra-num "\nDimension neta 3 m: "))))
          (if (and a b c (> a 0) (/= cod "") (/= niv "") (not (wcmatch cod "*|*")) (not (wcmatch niv "*|*")))
            (progn
              (if (not (tblsearch "LAYER" "METRA_DATOS"))
                (entmake '((0 . "LAYER") (100 . "AcDbSymbolTableRecord") (100 . "AcDbLayerTableRecord") (2 . "METRA_DATOS") (70 . 0) (62 . 3) (6 . "Continuous") (290 . 0))))
              (setq p (trans (cadr sel) 1 0)
                    s (strcat "METRA1|" tipo "|" cod "|" niv "|1|" (metra-str a) "|" (metra-str b) "|" (metra-str c) "|" ref))
              (if (entmake (list '(0 . "TEXT") '(8 . "METRA_DATOS") (cons 10 p) '(40 . 0.10) (cons 1 s)))
                (princ "\nRegistro creado. Guarde como DXF ASCII.")
                (princ "\nNo se creo el registro.")))
            (princ "\nDatos incompletos.")))))) (princ))
(princ "\nMETRA-IA: comando METRA. Un registro por elemento. Dimensiones en metros.")
(princ)
