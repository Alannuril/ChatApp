import React, { useState } from "react";
import { View, Text, TextInput, Button, StyleSheet, Alert, TouchableOpacity, ActivityIndicator } from "react-native";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase/config";
import { router } from "expo-router";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false); 

  const handleRegister = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Error", "Email dan password tidak boleh kosong");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Error", "Password minimal 6 karakter");
      return;
    }

    setIsLoading(true); 
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
      Alert.alert(
        "Berhasil", 
        "Akun berhasil dibuat! Anda akan diarahkan ke chat.",
        [
          { 
            text: "OK", 
            onPress: () => {
              // Small delay before redirect
              setTimeout(() => {
                router.replace("/chat");
              }, 500);
            }
          }
        ]
      );
    } catch (error: any) {
      let errorMessage = "Gagal mendaftar";
      if (error.code === 'auth/email-already-in-use') {
        errorMessage = "Email sudah terdaftar";
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = "Format email tidak valid";
      } else if (error.code === 'auth/weak-password') {
        errorMessage = "Password terlalu lemah";
      }
      Alert.alert("Gagal mendaftar", errorMessage);
    } finally {
      setIsLoading(false); 
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Daftar Akun Baru</Text>

      <TextInput
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        style={styles.input}
        editable={!isLoading}
      />

      <TextInput
        placeholder="Password (minimal 6 karakter)"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        style={styles.input}
        editable={!isLoading}
      />

      <Button 
        title={isLoading ? "Mendaftar..." : "Daftar"} 
        onPress={handleRegister} 
        disabled={isLoading}
      />

      {isLoading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#007AFF" />
          <Text style={styles.loadingText}>Membuat akun...</Text>
        </View>
      )}

      <TouchableOpacity onPress={() => router.push("/")} disabled={isLoading}>
        <Text style={styles.loginLink}>
          Sudah punya akun? Login di sini
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: "center",
  },
  title: {
    fontSize: 26,
    textAlign: "center",
    marginBottom: 18,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    borderColor: "#ccc",
  },
  loginLink: {
    marginTop: 15,
    textAlign: "center",
    color: "blue",
  },
  loadingContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 15,
  },
  loadingText: {
    marginLeft: 10,
    color: '#666',
  },
});
