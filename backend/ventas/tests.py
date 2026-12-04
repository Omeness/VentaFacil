from datetime import timedelta
from unittest import mock

from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Negocio, RegistroAuditoria, SesionToken, Usuario

URL_PIN = '/api/auth/verify-pin/'


class VerifyPinTests(APITestCase):
    def setUp(self):
        negocio = Negocio.objects.create(nombre='Negocio test')
        self.admin = Usuario(
            negocio=negocio,
            nombre='Admin',
            identificador_acceso='admin',
            rol=Usuario.ROL_ADMINISTRADOR,
        )
        self.admin.set_password('secreta')
        self.admin.set_pin('1234')
        self.admin.save()
        SesionToken.objects.create(token='tok-admin', usuario=self.admin)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer tok-admin')

    def fallar(self, veces):
        resp = None
        for _ in range(veces):
            resp = self.client.post(URL_PIN, {'pin': '0000'}, format='json')
        return resp

    def test_pin_incorrecto_informa_intentos_restantes(self):
        resp = self.fallar(1)
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.data['intentos_restantes'], 4)
        self.assertFalse(resp.data['bloqueado'])

        resp = self.fallar(3)
        self.assertEqual(resp.data['intentos_restantes'], 1)

    def test_quinto_intento_bloquea_por_90_segundos(self):
        resp = self.fallar(5)
        self.assertEqual(resp.status_code, 429)
        self.assertTrue(resp.data['bloqueado'])
        self.assertEqual(resp.data['intentos_restantes'], 0)
        self.assertEqual(resp.data['segundos_restantes'], 90)
        self.assertTrue(RegistroAuditoria.objects.filter(accion='PIN_BLOQUEADO').exists())

    def test_bloqueado_rechaza_incluso_pin_correcto(self):
        self.fallar(5)
        resp = self.client.post(URL_PIN, {'pin': '1234'}, format='json')
        self.assertEqual(resp.status_code, 429)

    def test_bloqueo_expira_tras_90_segundos(self):
        self.fallar(5)
        despues = timezone.now() + timedelta(seconds=91)
        with mock.patch('django.utils.timezone.now', return_value=despues):
            estado = self.client.get(URL_PIN).data
            self.assertFalse(estado['bloqueado'])
            self.assertEqual(estado['intentos_restantes'], 5)
            resp = self.client.post(URL_PIN, {'pin': '1234'}, format='json')
        self.assertEqual(resp.status_code, 200)

    def test_get_devuelve_estado_actual(self):
        self.fallar(2)
        estado = self.client.get(URL_PIN).data
        self.assertEqual(estado['intentos_restantes'], 3)
        self.assertFalse(estado['bloqueado'])

    def test_pin_correcto_reinicia_intentos(self):
        self.fallar(3)
        resp = self.client.post(URL_PIN, {'pin': '1234'}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(self.client.get(URL_PIN).data['intentos_restantes'], 5)


class EditarPerfilTests(APITestCase):
    def setUp(self):
        self.negocio = Negocio.objects.create(nombre='Negocio test')
        self.admin = self.crear_usuario('admin', Usuario.ROL_ADMINISTRADOR, 'tok-admin')
        self.admin.set_pin('1234')
        self.admin.save()
        self.client.credentials(HTTP_AUTHORIZATION='Bearer tok-admin')

    def crear_usuario(self, identificador, rol, token):
        u = Usuario(negocio=self.negocio, nombre=identificador, identificador_acceso=identificador, rol=rol)
        u.set_password('secreta')
        u.save()
        SesionToken.objects.create(token=token, usuario=u)
        return u

    def test_cambiar_pin_con_password_correcta(self):
        resp = self.client.post('/api/auth/cambiar-pin/', {'password_actual': 'secreta', 'pin_nuevo': '9876'}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_pin('9876'))
        self.assertTrue(RegistroAuditoria.objects.filter(accion='CAMBIAR_PIN').exists())

    def test_cambiar_pin_desbloquea_el_pin(self):
        self.admin.pin_bloqueado_hasta = timezone.now() + timedelta(minutes=1)
        self.admin.save()
        self.client.post('/api/auth/cambiar-pin/', {'password_actual': 'secreta', 'pin_nuevo': '9876'}, format='json')
        self.admin.refresh_from_db()
        self.assertFalse(self.admin.pin_esta_bloqueado())

    def test_cambiar_pin_rechaza_password_incorrecta_sin_cerrar_sesion(self):
        resp = self.client.post('/api/auth/cambiar-pin/', {'password_actual': 'mala', 'pin_nuevo': '9876'}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_pin('1234'))

    def test_cambiar_pin_valida_formato(self):
        resp = self.client.post('/api/auth/cambiar-pin/', {'password_actual': 'secreta', 'pin_nuevo': '12a'}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_vendedor_no_puede_cambiar_pin(self):
        self.crear_usuario('vend', Usuario.ROL_VENDEDOR, 'tok-vend')
        self.client.credentials(HTTP_AUTHORIZATION='Bearer tok-vend')
        resp = self.client.post('/api/auth/cambiar-pin/', {'password_actual': 'secreta', 'pin_nuevo': '9876'}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_cambiar_password_cierra_otras_sesiones(self):
        SesionToken.objects.create(token='tok-otro-dispositivo', usuario=self.admin)
        resp = self.client.post(
            '/api/auth/cambiar-password/', {'password_actual': 'secreta', 'password_nueva': 'nueva123'}, format='json'
        )
        self.assertEqual(resp.status_code, 200)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password('nueva123'))
        tokens = set(SesionToken.objects.filter(usuario=self.admin).values_list('token', flat=True))
        self.assertEqual(tokens, {'tok-admin'})

    def test_cambiar_password_valida_largo_y_que_sea_distinta(self):
        corta = self.client.post(
            '/api/auth/cambiar-password/', {'password_actual': 'secreta', 'password_nueva': '123'}, format='json'
        )
        igual = self.client.post(
            '/api/auth/cambiar-password/', {'password_actual': 'secreta', 'password_nueva': 'secreta'}, format='json'
        )
        self.assertEqual(corta.status_code, 400)
        self.assertEqual(igual.status_code, 400)

    def test_cinco_fallos_bloquean_la_cuenta_y_cierran_sesion(self):
        for _ in range(5):
            resp = self.client.post(
                '/api/auth/cambiar-password/', {'password_actual': 'mala', 'password_nueva': 'nueva123'}, format='json'
            )
        self.assertEqual(resp.status_code, 429)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.esta_bloqueado())
        self.assertFalse(SesionToken.objects.filter(usuario=self.admin).exists())
