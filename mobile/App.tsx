// App Android do Vale das Frutas (Expo). Ele abre o site do Vale das Frutas dentro do app (WebView):
// as mesmas telas, minijogos e histórias, com ícone, tela de abertura e o botão "voltar" do Android.
// O endereço do site fica em app.json -> expo.extra.siteUrl.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent, WebViewNavigation } from 'react-native-webview';
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';

const SITE = String(Constants.expoConfig?.extra?.siteUrl || '').replace(/\/$/, '');
const GOOGLE_WEB_CLIENT_ID = String(Constants.expoConfig?.extra?.googleWebClientId || '');

// Login com Google: o Google bloqueia o login dentro de WebView, então o app usa o login NATIVO do Android
// (a lista de contas do celular) e entrega o token para o site, que entra no Firebase com ele.
if (GOOGLE_WEB_CLIENT_ID) GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });

async function loginGoogleNativo(): Promise<{ idToken?: string; erro?: string }> {
  if (!GOOGLE_WEB_CLIENT_ID) return { erro: 'nao-configurado' };
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    await GoogleSignin.signOut().catch(() => {}); // sempre mostra a lista de contas
    const r = await GoogleSignin.signIn();
    if (r.type !== 'success') return { erro: 'cancelado' };
    return r.data.idToken ? { idToken: r.data.idToken } : { erro: 'sem-token' };
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) return { erro: 'cancelado' };
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return { erro: 'sem-play-services' };
      return { erro: String(err.code) };
    }
    return { erro: 'falhou' };
  }
}
const VERDE = '#6fa981';
const CREME = '#FBF3E7';

// Avisa o site que ele está dentro do app (ex.: esconde o login com Google, que o Google bloqueia em apps assim)
const AVISO_APP = `window.__VALE_APP__ = true; window.__VALE_APP_GOOGLE__ = ${GOOGLE_WEB_CLIENT_ID ? 'true' : 'false'}; true;`;

// Endereços que podem abrir dentro do app: o próprio site e o login do Firebase. O resto abre no navegador.
function abreDentroDoApp(url: string): boolean {
  if (!url || url.startsWith('about:') || url.startsWith('data:') || url.startsWith('blob:')) return true;
  try {
    const host = new URL(url).host;
    return host === new URL(SITE).host || host.endsWith('.firebaseapp.com');
  } catch {
    return false;
  }
}

export default function App() {
  const web = useRef<WebView>(null);
  const [podeVoltar, setPodeVoltar] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [semInternet, setSemInternet] = useState(false);

  // botão "voltar" do Android: volta uma tela no site; na primeira tela, fecha o app
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (podeVoltar && web.current) {
        web.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [podeVoltar]);

  const aoNavegar = useCallback((nav: WebViewNavigation) => setPodeVoltar(nav.canGoBack), []);

  // O site pede o login com Google ({ tipo: 'google-login' }); a resposta volta em window.__valeGoogleResposta
  const aoReceberMensagem = useCallback(async (e: WebViewMessageEvent) => {
    let msg: { tipo?: string } = {};
    try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (msg.tipo !== 'google-login') return;
    const resposta = await loginGoogleNativo();
    web.current?.injectJavaScript(`window.__valeGoogleResposta && window.__valeGoogleResposta(${JSON.stringify(resposta)}); true;`);
  }, []);

  const tentarDeNovo = () => {
    setSemInternet(false);
    setCarregando(true);
    web.current?.reload();
  };

  if (!SITE) {
    return (
      <View style={estilos.centro}>
        <Text style={estilos.titulo}>Falta o endereço do site</Text>
        <Text style={estilos.texto}>Coloque o endereço em app.json, em expo.extra.siteUrl, e gere o app de novo.</Text>
      </View>
    );
  }

  return (
    <View style={estilos.tela}>
      <StatusBar style="light" backgroundColor={VERDE} />
      <View style={estilos.faixaStatus} />
      <WebView
        ref={web}
        source={{ uri: SITE }}
        style={estilos.web}
        injectedJavaScriptBeforeContentLoaded={AVISO_APP}
        javaScriptEnabled
        domStorageEnabled
        // vídeos e áudios das histórias tocam sem precisar de um toque a mais
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        setSupportMultipleWindows={false}
        overScrollMode="never"
        textZoom={100}
        onNavigationStateChange={aoNavegar}
        onMessage={aoReceberMensagem}
        onLoadEnd={() => setCarregando(false)}
        onError={() => setSemInternet(true)}
        onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500) setSemInternet(true); }}
        onShouldStartLoadWithRequest={(req) => {
          if (abreDentroDoApp(req.url)) return true;
          void Linking.openURL(req.url); // links externos (ex.: e-mail, outros sites) abrem fora do app
          return false;
        }}
      />

      {carregando && !semInternet && (
        <View style={[StyleSheet.absoluteFill, estilos.centro]}>
          <ActivityIndicator size="large" color={VERDE} />
        </View>
      )}

      {semInternet && (
        <View style={[StyleSheet.absoluteFill, estilos.centro]}>
          <Text style={estilos.titulo}>Sem conexão</Text>
          <Text style={estilos.texto}>O Vale das Frutas precisa de internet. Confira a conexão e tente de novo.</Text>
          <Pressable style={estilos.botao} onPress={tentarDeNovo}>
            <Text style={estilos.botaoTexto}>Tentar de novo</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: CREME },
  faixaStatus: { height: Constants.statusBarHeight, backgroundColor: VERDE },
  web: { flex: 1, backgroundColor: CREME },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: CREME },
  titulo: { fontSize: 22, fontWeight: '800', color: '#2f6b47', marginBottom: 8, textAlign: 'center' },
  texto: { fontSize: 15, color: '#555', textAlign: 'center', lineHeight: 21 },
  botao: { marginTop: 20, backgroundColor: VERDE, paddingVertical: 12, paddingHorizontal: 28, borderRadius: 999 },
  botaoTexto: { color: '#fff', fontWeight: '800', fontSize: 16 }
});
