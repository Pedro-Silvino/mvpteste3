import pytest

from app.ingest import _client_address


class FakeRequest:
    def __init__(self, forwarded: str | None, peer: str = "10.0.0.7"):
        self.headers = {"x-forwarded-for": forwarded} if forwarded is not None else {}
        self.client = type("C", (), {"host": peer})()


def test_default_trusts_one_proxy_and_takes_the_last_value(monkeypatch):
    monkeypatch.delenv("TRUSTED_PROXY_COUNT", raising=False)
    assert _client_address(FakeRequest("1.2.3.4, 198.51.100.1")) == "198.51.100.1"


def test_two_proxies_take_the_second_from_the_end(monkeypatch):
    # cliente -> CDN -> hospedagem -> worker: o último valor é a CDN, o penúltimo é o cliente real
    monkeypatch.setenv("TRUSTED_PROXY_COUNT", "2")
    assert _client_address(FakeRequest("203.0.113.9, 172.16.0.5")) == "203.0.113.9"


def test_two_proxies_ignore_values_forged_at_the_start(monkeypatch):
    monkeypatch.setenv("TRUSTED_PROXY_COUNT", "2")
    forged = "9.9.9.9, 203.0.113.9, 172.16.0.5"  # o cliente mandou 9.9.9.9 por conta própria
    assert _client_address(FakeRequest(forged)) == "203.0.113.9"


def test_different_clients_behind_two_proxies_get_different_addresses(monkeypatch):
    monkeypatch.setenv("TRUSTED_PROXY_COUNT", "2")
    a = _client_address(FakeRequest("203.0.113.9, 172.16.0.5"))
    b = _client_address(FakeRequest("203.0.113.77, 172.16.0.5"))
    assert a != b


def test_zero_proxies_ignores_the_header_entirely(monkeypatch):
    monkeypatch.setenv("TRUSTED_PROXY_COUNT", "0")
    assert _client_address(FakeRequest("1.2.3.4", peer="192.0.2.50")) == "192.0.2.50"


def test_header_shorter_than_the_proxy_count_falls_back_to_the_peer(monkeypatch):
    # o pedido não passou por todos os proxies esperados: o cabeçalho não é confiável
    monkeypatch.setenv("TRUSTED_PROXY_COUNT", "2")
    assert _client_address(FakeRequest("1.2.3.4", peer="192.0.2.50")) == "192.0.2.50"


def test_missing_header_uses_the_peer(monkeypatch):
    monkeypatch.delenv("TRUSTED_PROXY_COUNT", raising=False)
    assert _client_address(FakeRequest(None, peer="192.0.2.50")) == "192.0.2.50"


@pytest.mark.parametrize("bad", ["", "abc", "-1", "9"])
def test_invalid_count_falls_back_to_one(monkeypatch, bad):
    monkeypatch.setenv("TRUSTED_PROXY_COUNT", bad)
    assert _client_address(FakeRequest("1.2.3.4, 198.51.100.1")) == "198.51.100.1"
