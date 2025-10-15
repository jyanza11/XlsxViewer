import { kendoLicenseUrl, themeUrl } from "@/constants/kendo";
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

type PdfViewerProps = {
  fileUrl?: string;
  base64?: string; // WITHOUT data: prefix
  fileName?: string;
  height?: number; // dp
  style?: ViewStyle;
  onReady?: () => void;
  onError?: (message: string) => void;
  onLog?: (message: string) => void;
};

export type PdfViewerRef = {
  loadData: () => void;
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

const HTML = `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1"/>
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
  #pdfViewer { 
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
</style>
<script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.6.82/pdf.min.mjs" type="module"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.6.82/pdf.worker.min.mjs" type="module"></script>
<script src="https://kendo.cdn.telerik.com/2025.3.1002/js/kendo.all.min.js" type="module"></script>
${kendoLicenseUrl ? `<script src="${kendoLicenseUrl}"></script>` : ""}
</head>
<body>
  <div id="wrap">
    <div id="pdfViewer"></div>
  </div>
<script type="module">
(function() {
  var pdfViewerInstance = null;
  var isLoading = false;
  var pendingLoad = null;

  function post(msg) {
    try {
      (window.ReactNativeWebView || window).postMessage(JSON.stringify(msg));
    } catch (e) {}
  }

  function base64ToBlob(input) {
    try {
      var base64 = input;
      var detectedMime = "application/pdf";
      if (typeof input === "string" && input.indexOf("data:") === 0) {
        var match = input.match(/^data:([^;]+);base64,(.*)$/);
        if (match) {
          detectedMime = match[1] || detectedMime;
          base64 = match[2];
        }
      }

      var binary = atob(base64);
      var len = binary.length;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
      return new Blob([bytes], { type: detectedMime });
    } catch (e) {
      post({ type: "error", message: "Error al decodificar base64: " + (e && e.message) });
      return null;
    }
  }

  async function init() {
    try {
      // Prepare the file first if we have pendingLoad
      var initialFileUrl = "";
      if (pendingLoad) {
        var payload = pendingLoad;
        pendingLoad = null;
        
        // Process the payload to get a URL
        var fileBlob = null;
        
        if (payload.fileUrl) {
          try {
            const res = await fetch(payload.fileUrl, { cache: "no-store", mode: "cors" });
            if (res.ok) {
              fileBlob = await res.blob();
            }
          } catch (e) {
            post({ type: "error", message: "Error al obtener PDF: " + (e && e.message) });
          }
        } else if (payload.base64) {
          fileBlob = base64ToBlob(payload.base64);
        }
        
        if (fileBlob) {
          initialFileUrl = URL.createObjectURL(fileBlob);
          post({ type: "log", message: "PDF URL creado: " + initialFileUrl.substring(0, 50) + "..." });
        }
      }

      // Initialize PDFViewer with the file URL
      $("#pdfViewer").kendoPDFViewer({
        pdfjsProcessing: {
          file: initialFileUrl
        },
        width: "100%",
        height: "100%",
        toolbar: true,
        render: function(e) {
          post({ type: "log", message: "Página renderizada: " + (e.page && e.page.pageNumber ? e.page.pageNumber : "") });
        },
        open: function(e) {
          post({ type: "log", message: "PDF abierto: " + (e.file && e.file.name ? e.file.name : "") });
        },
        error: function(e) {
          post({ type: "error", message: "Error PDF: " + (e && e.message ? e.message : "desconocido") });
        }
      });

      pdfViewerInstance = $("#pdfViewer").data("kendoPDFViewer");
      post({ type: "ready" });
      
    } catch (e) {
      post({ type: "error", message: "Error de inicialización: " + (e && e.message) });
    }
  }

  async function loadDocument(payload) {
    if (isLoading) { pendingLoad = payload; return; }
    try {
      isLoading = true;

      if (!pdfViewerInstance) {
        pdfViewerInstance = $("#pdfViewer").data("kendoPDFViewer");
      }
      if (!pdfViewerInstance) {
        pendingLoad = payload; 
        isLoading = false; 
        return;
      }

      var fileBlob = null;

      if (payload.fileUrl) {
        try {
          const res = await fetch(payload.fileUrl, { cache: "no-store", mode: "cors" });
          if (!res.ok) { throw new Error("HTTP " + res.status + ": " + res.statusText); }
          fileBlob = await res.blob();
        } catch (fetchError) {
          post({ type: "error", message: "Error fetch: " + (fetchError && fetchError.message) });
          isLoading = false; 
          return;
        }
      } else if (payload.base64) {
        fileBlob = base64ToBlob(payload.base64);
        if (!fileBlob) {
          post({ type: "error", message: "Error decodificando base64" });
          isLoading = false; 
          return;
        }
      }

      if (fileBlob) {
        var objectUrl = URL.createObjectURL(fileBlob);
        
        // Destroy and recreate the PDFViewer with new file
        pdfViewerInstance.destroy();
        $("#pdfViewer").empty();
        
        $("#pdfViewer").kendoPDFViewer({
          pdfjsProcessing: {
            file: objectUrl
          },
          width: "100%",
          height: "100%",
          toolbar: true,
          render: function(e) {
            post({ type: "log", message: "Página: " + (e.page && e.page.pageNumber ? e.page.pageNumber : "") });
          },
          open: function(e) {
            post({ type: "log", message: "PDF cargado" });
          },
          error: function(e) {
            post({ type: "error", message: "Error: " + (e && e.message ? e.message : "desconocido") });
          }
        });
        
        pdfViewerInstance = $("#pdfViewer").data("kendoPDFViewer");
        post({ type: "log", message: "PDF actualizado con: " + objectUrl.substring(0, 50) + "..." });
      }
    } catch (e) {
      post({ type: "error", message: "Error carga: " + (e && e.message) });
    } finally {
      isLoading = false;
    }
  }

  function handleMsg(ev) {
    try {
      var data = ev && ev.data; if (typeof data === "string") data = JSON.parse(data); if (!data) return;
      if (data.type === "init") { init(); }
      else if (data.type === "load") { var payload = data.payload || {}; loadDocument(payload); }
    } catch (e) {
      post({ type: "error", message: "Error de puente PDF: " + (e && e.message) });
    }
  }

  window.addEventListener("message", handleMsg);
  document.addEventListener("message", handleMsg);

  if (window.__INIT__) {
    if (window.__INIT__.payload) { pendingLoad = window.__INIT__.payload; }
    init();
  }
})();
</script>
</body>
</html>
`;

const PdfViewer = forwardRef<PdfViewerRef, PdfViewerProps>(function PdfViewer(
  props,
  ref
) {
  const {
    fileUrl,
    base64,
    fileName = "sample.pdf",
    height = 600,
    style,
    onReady,
    onError,
    onLog,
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
  }));

  useEffect(() => {
    if (fileUrl && !base64) {
      fetchFileFromUrl();
    }
  }, [fileUrl, base64, fetchFileFromUrl]);

  useEffect(() => {
    if (webViewRef.current && !isLoadingFile && (base64 || fetchedBase64)) {
      loadData();
    }
  }, [base64, fetchedBase64, isLoadingFile, loadData]);

  const injected = useMemo(() => {
    const finalBase64 = fetchedBase64 || base64;
    const payload = {
      fileUrl: finalBase64 ? undefined : fileUrl,
      base64: finalBase64,
      fileName,
    };
    const initObj = {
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
        onError?.(message);
      } else if (data?.type === "log") onLog?.(data.message || "");
    } catch {
      // Silently handle parsing errors
    }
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

export default PdfViewer;
