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
