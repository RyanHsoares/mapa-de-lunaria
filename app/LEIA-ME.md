# Mapa de Lunaria para Android

App Android que abre o mapa em tela cheia, em pé, sem precisar de internet. Os arquivos do mapa (index.html, css, js) e o Three.js vão dentro do app.

## Como o APK é feito

A cada envio para a branch `main`, o GitHub Actions (`.github/workflows/app-android.yml`):

1. roda `app/preparar.sh`, que copia o mapa para dentro do app e troca o Three.js da internet pela cópia em `app/vendor/`;
2. compila o APK;
3. coloca o `Mapa-de-Lunaria.apk` na página **Releases** do repositório, sempre com a versão mais nova.

Para compilar no computador (precisa do Android SDK):

```
bash app/preparar.sh
cd app
./gradlew assembleDebug
```

O APK sai em `app/mapa/build/outputs/apk/debug/`.

## Detalhes

- Código do app: `app/mapa/src/main/java/.../MainActivity.java`, uma tela com um WebView.
- Links para fora do mapa abrem no navegador do celular.
- O app é assinado com a chave de teste em `app/chave/debug.keystore`. Ela é fixa para que cada versão nova instale por cima da anterior. Para publicar numa loja, seria preciso uma chave própria e guardada fora do repositório.
- iPhone fica para depois: exige um Mac e uma conta paga da Apple.
