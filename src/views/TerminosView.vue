<script setup lang="ts">
import { RouterLink } from 'vue-router'
import BrandLogo from '../components/BrandLogo.vue'
</script>

<template>
  <main class="terms">
    <header class="terms__header">
      <BrandLogo />
      <p class="terms__back"><RouterLink class="terms__link" to="/">Volver al ingreso</RouterLink></p>
      <h1 class="terms__title">Términos y condiciones</h1>
      <p class="terms__lead">Bolsa de Empleo Digital del Centro Comercial e Industrial de San José (CCISJ).</p>
    </header>

    <section class="terms__section">
      <h2 class="terms__heading">1. Quién opera el sistema</h2>
      <p class="terms__text">
        El sistema es operado por el CCISJ para gestionar socios, caja, postulantes y ofertas de empleo.
        El uso implica aceptar estas condiciones.
      </p>
    </section>
    

    <section class="terms__section">
      <h2 class="terms__heading">2. Cuentas</h2>
      <ul class="terms__list">
        <li class="terms__item">El postulante es responsable de la veracidad de sus datos, cédula y CV.</li>
        <li class="terms__item">El socio usa la cuenta habilitada por la administración. Una clave provisional vence a las 24 horas.</li>
        <li class="terms__item">El administrador gestiona padrones, caja y habilitación de acceso.</li>
        <li class="terms__item">Una cuenta dada de baja no puede ingresar. Un socio moroso sí puede usar el sistema.</li>
      </ul>
    </section>

    <section class="terms__section">
      <h2 class="terms__heading">3. Datos personales</h2>
      <ul class="terms__list">
        <li class="terms__item">
          El CCISJ (Artigas 525, San José de Mayo, San José) es el responsable de los datos personales que se tratan en el
          sistema, de acuerdo con la Ley N.º 18.331 de Protección de Datos Personales.
        </li>
        <li class="terms__item">
          Se tratan cédulas, correos, teléfonos, CV, fotos y datos de caja, con la finalidad de operar la bolsa de empleo y
          la administración del Centro.
        </li>
        <li class="terms__item">
          Si el postulante ingresa con Google, se usan el nombre, el correo y la foto de perfil de su cuenta de Google.
        </li>
        <li class="terms__item">
          El socio solo ve el CV asociado a una postulación a su oferta, no todos los CV del perfil.
        </li>
        <li class="terms__item">
          La base de datos y los archivos se almacenan en servicios de Amazon Web Services ubicados en Estados Unidos, y los
          correos se envían a través de Gmail (Google). El postulante, al aceptar estos términos en su registro, consiente
          que sus datos se traten en esos servicios fuera de Uruguay.
        </li>
      </ul>
    </section>

    <section class="terms__section">
      <h2 class="terms__heading">4. Plazo de conservación de los datos</h2>
      <ul class="terms__list">
        <li class="terms__item">
          Los datos del postulante (datos personales, foto, perfiles, CV y postulaciones) se conservan mientras su cuenta
          exista. Cuando el postulante elimina su cuenta, se borran de inmediato y de forma definitiva, y sus CV se borran
          del almacenamiento de archivos en pocos minutos.
        </li>
        <li class="terms__item">
          Si el postulante pasa dos meses sin actividad, se le pide que confirme su interés; si no lo hace en los 7 días
          siguientes, sus perfiles dejan de mostrarse a las empresas, pero sus datos se conservan hasta que vuelva a
          confirmar o elimine su cuenta.
        </li>
        <li class="terms__item">
          Al reemplazar o eliminar un CV, el archivo anterior se borra en pocos minutos.
        </li>
        <li class="terms__item">
          Los datos de los socios se conservan mientras integren el padrón. Si se dan de baja, se conservan sus datos y sus
          registros contables (deuda, pagos e historial) durante el plazo que exijan las normas contables y tributarias
          aplicables.
        </li>
        <li class="terms__item">
          Las copias de seguridad de la base de datos se guardan 7 días. Los datos eliminados pueden permanecer en esas
          copias hasta que venzan, sin estar disponibles en el sistema.
        </li>
      </ul>
    </section>

    <section class="terms__section">
      <h2 class="terms__heading">5. Derechos del titular de los datos</h2>
      <p class="terms__text">
        Según la Ley N.º 18.331, cada persona puede acceder a sus datos, pedir que se corrijan o que se eliminen.
        El postulante puede consultar y corregir sus datos en «Mi perfil» y eliminar su cuenta desde esa misma pantalla.
        La eliminación es definitiva: borra sus datos personales, su foto, sus perfiles, sus CV y sus postulaciones, y se
        le envía un correo para avisarle. Los datos de los socios dados de baja se conservan junto con sus registros
        contables (sección 4). Para ejercer estos derechos por otra vía, por ejemplo si no puede ingresar a su cuenta,
        puede escribir a
        <a class="terms__link" href="mailto:info@ccisanjose.com.uy">info@ccisanjose.com.uy</a>, llamar al 4342 2052 o
        acercarse a Artigas 525, San José de Mayo, San José.
      </p>
    </section>

    <section class="terms__section">
      <h2 class="terms__heading">6. Contenido y archivos</h2>
      <p class="terms__text">
        Está prohibido subir archivos que no sean el CV o la foto declarados, o contenido ilícito.
        El sistema verifica el tipo real del archivo (no solo la extensión).
      </p>
    </section>

    <section class="terms__section">
      <h2 class="terms__heading">7. Comunicaciones</h2>
      <ul class="terms__list">
        <li class="terms__item">
          El postulante recibe notificaciones en la campana del sistema y por correo: la bienvenida al registrarse, el
          resultado de una postulación cuando la empresa decide informárselo y consultas periódicas para confirmar que
          sigue buscando empleo. Si no confirma, sus perfiles se ocultan de la bolsa. Si elimina su cuenta, recibe un aviso
          por correo.
        </li>
        <li class="terms__item">
          El socio recibe por correo sus datos de acceso al ser dado de alta. Después, recibe los comunicados del CCISJ y un
          saludo en su aniversario, en la campana del sistema y por correo. Puede desactivar los correos; en ese caso,
          sigue recibiendo esos avisos en la campana.
        </li>
        <li class="terms__item">
          El postulante puede pausar su visibilidad en la bolsa en cualquier momento.
        </li>
      </ul>
    </section>

    <section class="terms__section">
      <h2 class="terms__heading">8. Limitación</h2>
      <p class="terms__text">
        El sistema facilita el contacto entre empresas y postulantes. No constituye una oferta de empleo ni una
        contratación por parte del CCISJ.
      </p>
    </section>
  </main>
</template>

<style scoped>
@layer blocks {
  .terms {
    max-width: 760px;
    margin: 0 auto;
    padding: 32px 20px 64px;
    color: var(--t-fg-24352b);
    line-height: 1.6;
  }
  .terms__header { margin: 0; }
  .terms__back { margin: 12px 0 0; }
  .terms__title { margin: 12px 0 8px; }
  .terms__lead { margin: 0; }
  .terms__section { margin: 0; }
  .terms__heading { margin: 28px 0 0; font-size: 1.1rem; }
  .terms__text { margin: 0; }
  .terms__list { margin: 8px 0 0; padding-left: 1.25rem; }
  .terms__item { margin: 0; }
  .terms__link { color: var(--t-fg-08775f); text-decoration: none; }
  .terms__link:hover { text-decoration: underline; }
}
</style>
