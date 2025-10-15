import SpreadsheetViewer, {
  SpreadsheetViewerRef,
} from "@/components/spreadsheet-viewer";
import { fileBase64 } from "@/constants/files";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Button,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function HomeScreen() {
  const [error, setError] = useState<string | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const spreadsheetRef = useRef<SpreadsheetViewerRef>(null);

  const handleError = (message: string) => {
    setError(message);
    setIsLoading(false);
  };

  const handleLog = (message: string) => {
    // Only log important messages
    if (message.includes("Failed to fetch") || message.includes("error")) {
      console.log("Hoja de cálculo:", message);
    }
  };

  const handleReady = () => {
    console.log("Hoja de cálculo lista");
    setIsLoading(false);
  };

  const handleRetry = () => {
    setError(undefined);
    setIsLoading(true);
    // Reset the component state to trigger a fresh load
  };

  // Simple timeout - just show the spreadsheet after 3 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      if (isLoading) {
        console.log("Mostrando hoja de cálculo después del timeout");
        setIsLoading(false);
      }
    }, 3000); // 3 second timeout

    return () => clearTimeout(timer);
  }, [isLoading]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {error ? (
          <View style={styles.errorContainer}>
            <View style={styles.errorIcon}>
              <Text style={styles.errorEmoji}>📊</Text>
            </View>
            <Text style={styles.errorTitle}>
              No se puede cargar la hoja de cálculo
            </Text>
            <Text style={styles.errorText}>{error}</Text>
            <View style={styles.retryButtonContainer}>
              <Button
                title="🔄 Reintentar"
                onPress={handleRetry}
                color="#ffffff"
              />
            </View>
          </View>
        ) : isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007AFF" />
            <Text style={styles.loadingText}>Cargando hoja de cálculo...</Text>
          </View>
        ) : (
          <SpreadsheetViewer
            ref={spreadsheetRef}
            base64={fileBase64}
            // fileUrl="https://mobile.logiztikalliance.com:5004/app/api/PreAlertas/Download/DEM024842479/weight_report_per_box_summary_023_7555_25092025_041331.xlsx"
            showExportPdfButton={false}
            onError={handleError}
            onLog={handleLog}
            onReady={handleReady}
            style={{ flex: 1 }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
    backgroundColor: "#f8f9fa",
  },
  errorIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  errorEmoji: {
    fontSize: 32,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#2c3e50",
    marginBottom: 16,
    textAlign: "center",
  },
  errorText: {
    color: "#6c757d",
    fontSize: 16,
    textAlign: "center",
    marginBottom: 32,
    lineHeight: 24,
    maxWidth: 300,
  },
  retryButtonContainer: {
    backgroundColor: "#007AFF",
    borderRadius: 25,
    paddingHorizontal: 4,
    paddingVertical: 4,
    shadowColor: "#007AFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8f9fa",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#2c3e50",
    fontWeight: "500",
  },
});
