import PdfViewer from "@/components/pdf-viewer";
import { pdfSample } from "@/constants/files";
import React from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function Explore() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <PdfViewer
          base64={pdfSample}
          // fileUrl="https://pdfobject.com/pdf/sample.pdf"
          style={{ flex: 1 }}
        />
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
});
