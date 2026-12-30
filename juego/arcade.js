/* Utilidades comunes de los juegos del arcade. */
(function(global){
  'use strict';
  var Arcade = {};

  /* El tablero se ajusta al hueco que le queda en pantalla, sin deformarse.
     Se mide por JavaScript porque dentro del iframe del celular el CSS no
     alcanza a resolver el alto disponible. */
  Arcade.encajar = function(cv){
    var caja = cv.parentNode;
    function medir(){
      var ancho = caja.clientWidth, alto = caja.clientHeight;
      if(!ancho || !alto) return;
      var prop = cv.width / cv.height;
      var a = ancho, b = ancho / prop;
      if(b > alto){ b = alto; a = alto * prop; }
      a = Math.floor(a); b = Math.floor(b);
      cv.style.width = a + 'px';
      cv.style.height = b + 'px';
      cv.style.left = Math.round((ancho - a) / 2) + 'px';
      cv.style.top  = Math.round((alto  - b) / 2) + 'px';
    }
    medir();
    if(global.ResizeObserver){ new ResizeObserver(medir).observe(caja); }
    global.addEventListener('resize', medir);
    global.addEventListener('orientationchange', function(){ setTimeout(medir, 120); });
    return medir;
  };

  global.Arcade = Arcade;
})(window);
