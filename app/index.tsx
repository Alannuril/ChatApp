import { useState, useEffect } from "react";
import { 
  View, TextInput, Button, StyleSheet, Text, Alert, 
  ActivityIndicator, TouchableOpacity 
} from "react-native";
import { router } from "expo-router";
import { auth } from "../firebase/config";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  onAuthStateChanged 
} from "firebase/auth";

export default function IndexPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        router.replace("/chat");
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Error", "Please fill in both email and password");
      return;
    }

    setIsAuthenticating(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: any) {
      Alert.alert("Login Error", err.message);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const register = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Error", "Please fill in both email and password");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Error", "Password must be at least 6 characters");
      return;
    }

    setIsAuthenticating(true);
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: any) {
      Alert.alert("Register Error", err.message);
    } finally {
      setIsAuthenticating(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Chat App</Text>

      <TextInput
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
        autoCapitalize="none"
        keyboardType="email-address"
        editable={!isAuthenticating}
      />

      <TextInput
        placeholder="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={styles.input}
        editable={!isAuthenticating}
      />

      <Button 
        title={isAuthenticating ? "Logging in..." : "Login"} 
        onPress={login} 
        disabled={isAuthenticating}
      />

      <View style={{ height: 10 }} />

      {/* 🔥 TOMBOL MENUJU REGISTER PAGE */}
      <TouchableOpacity onPress={() => router.push("/register")}>
        <Text style={styles.registerLink}>
          Belum punya akun? Daftar di sini
        </Text>
      </TouchableOpacity>

      {isAuthenticating && (
        <View style={styles.authenticatingContainer}>
          <ActivityIndicator size="small" color="#007AFF" />
          <Text style={styles.authenticatingText}>Please wait...</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    justifyContent: "center", 
    padding: 20 
  },
  input: { 
    borderWidth: 1, 
    borderRadius: 8, 
    padding: 10, 
    marginBottom: 12,
    borderColor: '#ddd'
  },
  title: { 
    fontSize: 26, 
    textAlign: "center", 
    marginBottom: 20,
    fontWeight: 'bold'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  authenticatingContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  authenticatingText: {
    marginLeft: 10,
    fontSize: 14,
    color: '#666',
  },
  registerLink: {
    marginTop: 20,
    textAlign: "center",
    color: "#007AFF",
    fontSize: 14,
    textDecorationLine: "underline"
  }
});
