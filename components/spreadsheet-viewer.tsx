import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Dimensions, Platform, ViewStyle } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";

type SpreadsheetViewerNativeProps = {
  fileUrl?: string;
  base64?: string; // WITHOUT data: prefix
  fileName?: string;
  height?: number; // dp
  style?: ViewStyle;
  onReady?: () => void;
  onError?: (message: string) => void;
  onLog?: (message: string) => void;
  showExportPdfButton?: boolean;
};

export type SpreadsheetViewerRef = {
  loadData: () => void;
  requestExportPdf: () => void;
};

// Helper function to fetch file and convert to base64
const fetchFileAsBase64 = async (url: string): Promise<string> => {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(",")[1];
        resolve(base64);
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    throw new Error(
      `Failed to fetch file: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};

const themeUrl =
  process.env.EXPO_PUBLIC_KENDO_THEME ||
  "https://kendo.cdn.telerik.com/themes/12.0.1/default/default-main.css";

const kendoLicenseUrl = process.env.EXPO_PUBLIC_KENDO_LICENSE || "";

const HTML = `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta
  name="viewport"
  content="width=device-width, initial-scale=1"
/>
<link href="${themeUrl}" rel="stylesheet" />
<style>
  html, body { 
    margin: 0; 
    padding: 0; 
    font-family: Arial, sans-serif; 
    height: 100vh; 
    width: 100vw; 
    overflow: hidden;
    touch-action: pan-x pan-y pinch-zoom;
  }
  #wrap { 
    box-sizing: border-box; 
    padding: 8px; 
    height: 100vh; 
    width: 100vw; 
    display: flex; 
    flex-direction: column; 
    touch-action: pan-x pan-y pinch-zoom;
    position: relative;
  }
  #spreadsheet { 
    flex: 1; 
    width: 100%; 
    height: 100%;
    min-height: 0;
    outline: none;
    pointer-events: auto;
    touch-action: pan-x pan-y pinch-zoom;
    position: relative;
    z-index: 1;
  }
  .k-spreadsheet {
    height: 100% !important;
    width: 100% !important;
    pointer-events: auto;
    touch-action: pan-x pan-y pinch-zoom;
  }
  .k-spreadsheet-view {
    pointer-events: auto !important;
  }
  /* Forzar ocultación de overlays de carga */
  .k-overlay,
  .k-loading-mask {
    display: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
  }
  /* Loading indicator personalizado */
  #custom-loader {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    z-index: 9999;
    background: rgba(255, 255, 255, 0.9);
    padding: 20px 40px;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    display: none;
  }
  #custom-loader.active {
    display: block;
  }
  .loader-spinner {
    border: 3px solid #f3f3f3;
    border-top: 3px solid #3498db;
    border-radius: 50%;
    width: 40px;
    height: 40px;
    animation: spin 1s linear infinite;
    margin: 0 auto 10px;
  }
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  .loader-text {
    text-align: center;
    color: #333;
    font-size: 14px;
  }
</style>
<script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
<script src="https://unpkg.com/jszip/dist/jszip.min.js"></script>
<script src="https://kendo.cdn.telerik.com/2025.3.1002/js/kendo.all.min.js"></script>
${kendoLicenseUrl ? `<script src="${kendoLicenseUrl}"></script>` : ""}
</head>
<body>
  <div id="wrap">
    <div id="custom-loader">
      <div class="loader-spinner"></div>
      <div class="loader-text">Cargando archivo...</div>
    </div>
    <div id="spreadsheet" tabindex="0"></div>
  </div>
<script>
(function() {
  var spreadsheetInstance = null;
  var isLoading = false;
  var pendingLoad = null;
  var loader = null;

  function post(msg) {
    try {
      (window.ReactNativeWebView || window).postMessage(JSON.stringify(msg));
    } catch (e) {}
  }

  function showLoader() {
    if (!loader) loader = document.getElementById('custom-loader');
    if (loader) loader.className = 'active';
  }

  function hideLoader() {
    if (!loader) loader = document.getElementById('custom-loader');
    if (loader) loader.className = '';
    // Forzar limpieza de overlays de Kendo
    $('.k-overlay, .k-loading-mask').remove();
  }

  function base64ToBlob(input, mime) {
    try {
      var detectedMime = mime;
      var base64 = input;
      if (typeof input === "string" && input.indexOf("data:") === 0) {
        var match = input.match(/^data:([^;]+);base64,(.*)$/);
        if (match) {
          detectedMime = match[1] || mime;
          base64 = match[2];
        }
      }

      var binary = atob(base64);
      var len = binary.length;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
      return new Blob([bytes], { type: detectedMime || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    } catch (e) {
      post({ type: "error", message: "Error al decodificar base64: " + (e && e.message) });
      return null;
    }
  }

  function disableAllCells() {
    if (!spreadsheetInstance) return;
    try {
      // Deshabilitar todas las celdas en TODAS las hojas
      var sheets = spreadsheetInstance.sheets && spreadsheetInstance.sheets();
      if (sheets && sheets.length) {
        for (var i = 0; i < sheets.length; i++) {
          var s = sheets[i];
          // Rango completo máximo soportado por Excel (XFD:1048576)
          var fullRange = s.range("A1:XFD1048576");
          fullRange.enable(false);
        }
      } else {
        // Fallback: solo la hoja activa si no se pudo enumerar
        var sheet = spreadsheetInstance.activeSheet();
        if (sheet) {
          sheet.range("A1:XFD1048576").enable(false);
        }
      }
      post({ type: "log", message: "Todas las celdas en todas las hojas deshabilitadas para edición" });
    } catch (e) {
      post({ type: "log", message: "Error al deshabilitar celdas: " + (e && e.message) });
    }
  }

  function init(showExport) {
    try {
      $("#spreadsheet").kendoSpreadsheet({
        render: function() { 
          spreadsheetInstance = $("#spreadsheet").data("kendoSpreadsheet");
          
          // Limpiar y resize
          setTimeout(function() {
            if (spreadsheetInstance) {
              spreadsheetInstance.resize();
              hideLoader();
            }
          }, 100);
          
          post({ type: "ready" });
          
          // Cargar datos pendientes si los hay
          if (pendingLoad) {
            var dataToLoad = pendingLoad;
            pendingLoad = null;
            setTimeout(function() {
              loadWorkbook(dataToLoad);
            }, 300);
          }
        },
        change: function(arg) { 
          // Silenciar cambios
        },
        toolbar: false,
        pdf: { area: "sheet" },
        width: "100%",
        height: "100%"
      });
      
    } catch (e) {
      hideLoader();
      post({ type: "error", message: "Error de inicialización: " + (e && e.message) });
    }
  }

  async function loadWorkbook(payload) {
    if (isLoading) {
      pendingLoad = payload;
      return;
    }

    try {
      isLoading = true;
      showLoader();
      
      if (!spreadsheetInstance) {
        spreadsheetInstance = $("#spreadsheet").data("kendoSpreadsheet");
      }
      
      if (!spreadsheetInstance) {
        pendingLoad = payload;
        isLoading = false;
        hideLoader();
        return;
      }

      // Limpiar overlays antes de cargar
      hideLoader();
      
      var file = null;
      var name = payload.fileName || "workbook.xlsx";

      if (payload.fileUrl) {
        try {
          showLoader();
          const res = await fetch(payload.fileUrl, { 
            cache: "no-store",
            mode: "cors"
          });
          
          if (!res.ok) {
            throw new Error("HTTP " + res.status + ": " + res.statusText);
          }
          
          const blob = await res.blob();
          file = new File([blob], name, { 
            type: blob.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" 
          });
        } catch (fetchError) {
          hideLoader();
          post({ type: "error", message: "Error al obtener desde URL: " + (fetchError && fetchError.message) });
          isLoading = false;
          return;
        }
      } else if (payload.base64) {
        showLoader();
        const blob = base64ToBlob(payload.base64);
        if (!blob) {
          hideLoader();
          post({ type: "error", message: "Error al decodificar datos base64" });
          isLoading = false;
          return;
        }
        
        file = new File([blob], name, { type: blob.type });
      }

      if (file) {
        // Cargar el archivo
        await spreadsheetInstance.fromFile(file);
        
        // Esperar a que se procese completamente
        setTimeout(function() {
          // Deshabilitar todas las celdas (solo lectura)
          disableAllCells();
          
          // Limpiar overlays y resize
          hideLoader();
          if (spreadsheetInstance) {
            spreadsheetInstance.resize();
          }
          
          post({ type: "log", message: "Archivo cargado correctamente en modo solo lectura" });
        }, 500);
      }
      
    } catch (e) {
      hideLoader();
      post({ type: "error", message: "Error al cargar: " + (e && e.message) });
    } finally {
      isLoading = false;
    }
  }

  function handleMsg(ev) {
    try {
      var data = ev && ev.data;
      if (typeof data === "string") data = JSON.parse(data);
      if (!data) return;
      if (data.type === "init") {
        init(!!data.showExport);
      } else if (data.type === "load") {
        var payload = data.payload || {};
        loadWorkbook(payload);
      } else if (data.type === "exportPdf") {
        if (spreadsheetInstance) {
          spreadsheetInstance.saveAsPDF();
        }
      }
    } catch (e) {
      hideLoader();
      post({ type: "error", message: "Error de puente: " + (e && e.message) });
    }
  }

  window.addEventListener("message", handleMsg);
  document.addEventListener("message", handleMsg);
  
  window.addEventListener("resize", function() {
    if (spreadsheetInstance) {
      setTimeout(function() {
        spreadsheetInstance.resize();
        hideLoader();
      }, 100);
    }
  });

  // Limpiar overlays periódicamente durante la carga
  var cleanupInterval = setInterval(function() {
    if (isLoading) {
      $('.k-overlay, .k-loading-mask').remove();
    }
  }, 200);

  // Auto init
  if (window.__INIT__) {
    init(!!window.__INIT__.showExport);
    if (window.__INIT__.payload) {
      pendingLoad = window.__INIT__.payload;
    }
  }
})();
</script>
</body>
</html>
`;

const SpreadsheetViewerNative = forwardRef<
  SpreadsheetViewerRef,
  SpreadsheetViewerNativeProps
>(function SpreadsheetViewerNative(props, ref) {
  const {
    fileUrl,
    base64,
    fileName = "sample-file.xlsx",
    height = 600,
    style,
    onReady,
    onError,
    onLog,
    showExportPdfButton = true,
  } = props;

  const webViewRef = useRef<WebView>(null);
  const [fetchedBase64, setFetchedBase64] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  const fetchFileFromUrl = useCallback(async () => {
    if (!fileUrl || base64) return;

    try {
      setIsLoadingFile(true);
      const base64Data = await fetchFileAsBase64(fileUrl);
      setFetchedBase64(base64Data);
      setIsLoadingFile(false);
    } catch (error) {
      setIsLoadingFile(false);
      const errorMessage = `Error al obtener el archivo: ${
        error instanceof Error ? error.message : "Error desconocido"
      }`;
      onError?.(errorMessage);
    }
  }, [fileUrl, base64, onError]);

  const loadData = useCallback(() => {
    const finalBase64 = fetchedBase64 || base64;
    const payload = {
      fileUrl: finalBase64 ? undefined : fileUrl,
      base64: finalBase64,
      fileName,
    };

    webViewRef.current?.injectJavaScript(`
      (function(){ 
        window.postMessage(JSON.stringify({ type: "load", payload: ${JSON.stringify(
          payload
        )} }), "*"); 
      })();
      true;
    `);
  }, [fileUrl, base64, fileName, fetchedBase64]);

  useImperativeHandle(ref, () => ({
    loadData,
    requestExportPdf,
  }));

  useEffect(() => {
    if (fileUrl && !base64) {
      fetchFileFromUrl();
    }
  }, [fileUrl, base64, fetchFileFromUrl]);

  useEffect(() => {
    // Solo cargar cuando tengamos los datos listos y no estemos cargando el archivo
    if (
      webViewRef.current &&
      !isLoadingFile &&
      (fileUrl || base64 || fetchedBase64)
    ) {
      const timer = setTimeout(() => {
        loadData();
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [fileUrl, base64, fileName, loadData, fetchedBase64, isLoadingFile]);

  useEffect(() => {
    const handleResize = () => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          (function() {
            var spreadsheet = $("#spreadsheet").data("kendoSpreadsheet");
            if (spreadsheet) {
              spreadsheet.resize();
            }
            $('.k-overlay, .k-loading-mask').remove();
          })();
          true;
        `);
      }
    };

    const subscription = Dimensions.addEventListener("change", handleResize);
    return () => subscription?.remove();
  }, []);

  const injected = useMemo(() => {
    const finalBase64 = fetchedBase64 || base64;
    const payload = {
      fileUrl: finalBase64 ? undefined : fileUrl,
      base64: finalBase64,
      fileName,
    };
    const initObj = {
      showExport: false,
      payload,
    };
    return `
      window.__INIT__ = ${JSON.stringify(initObj)};
      true;
    `;
  }, [fileUrl, base64, fileName, fetchedBase64]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      if (data?.type === "ready") onReady?.();
      else if (data?.type === "error") {
        const message = data.message || "Unknown error";
        if (
          !message.includes("Failed to fetch") &&
          !message.includes("CORS") &&
          !message.includes("network")
        ) {
          onError?.(message);
        }
      } else if (data?.type === "log") onLog?.(data.message || "");
    } catch {
      // Silently handle parsing errors
    }
  };

  const requestExportPdf = () => {
    webViewRef.current?.injectJavaScript(`
      (function(){ window.postMessage(JSON.stringify({ type: "exportPdf" }), "*"); })();
      true;
    `);
  };

  const screenHeight = Dimensions.get("window").height;
  const fullHeight = screenHeight - (Platform.OS === "ios" ? 100 : 80);
  const heightPx = height && height < fullHeight ? height : fullHeight;

  return (
    <WebView
      ref={webViewRef}
      originWhitelist={["*"]}
      source={{ html: HTML }}
      injectedJavaScriptBeforeContentLoaded={injected}
      onMessage={onMessage}
      javaScriptEnabled={true}
      domStorageEnabled={true}
      allowsInlineMediaPlayback={true}
      allowsFullscreenVideo={true}
      mediaPlaybackRequiresUserAction={false}
      setSupportMultipleWindows={false}
      startInLoadingState={false}
      scalesPageToFit={false}
      scrollEnabled={true}
      bounces={false}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      style={[{ height: heightPx }, style]}
    />
  );
});

export default SpreadsheetViewerNative;
