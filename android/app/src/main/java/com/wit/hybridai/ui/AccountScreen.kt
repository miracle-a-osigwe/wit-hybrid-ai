package com.wit.hybridai.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.auth.FirebaseUser
import com.wit.hybridai.ui.theme.WitCream
import com.wit.hybridai.ui.theme.WitForest
import com.wit.hybridai.ui.theme.WitMoss
import com.wit.hybridai.ui.theme.WitOatmeal
import com.wit.hybridai.ui.theme.WitSage
import com.wit.hybridai.ui.theme.WitSageSoft
import com.wit.hybridai.ui.theme.WitSand
import com.wit.hybridai.ui.theme.WitTerracotta
import com.wit.hybridai.ui.theme.WitTerracottaSoft

@Composable
fun AccountScreen(
    user: FirebaseUser?,
    onLinkOrSignUp: (String, String, (String?) -> Unit) -> Unit,
    onSignIn: (String, String, (String?) -> Unit) -> Unit,
    onSignOut: () -> Unit
) {
    val isGuest = user == null || user.isAnonymous
    var isSignUp by remember { mutableStateOf(true) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var statusMsg by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(WitOatmeal),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = WitCream,
                border = BorderStroke(1.dp, WitSand)
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = if (isGuest) WitTerracottaSoft else WitSageSoft
                    ) {
                        Text(
                            text = if (isGuest) "Guest Session (Temporary)" else "Synced Account",
                            color = if (isGuest) WitTerracotta else WitSage,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = if (isGuest) "Save & Sync Discoveries" else (user?.email ?: "Synced Explorer"),
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = WitForest
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (isGuest) {
                            "Link an account to retain your Field Log across your Android phone and Web browser."
                        } else {
                            "Your discoveries sync automatically with the Web Dashboard."
                        },
                        fontSize = 13.sp,
                        color = WitMoss
                    )
                    if (user != null) {
                        Spacer(Modifier.height(10.dp))
                        Text("UID: ${user.uid}", fontSize = 11.sp, color = WitMoss)
                    }
                    if (!isGuest) {
                        Spacer(Modifier.height(12.dp))
                        OutlinedButton(
                            onClick = onSignOut,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, WitTerracotta)
                        ) {
                            Text("Sign Out", color = WitTerracotta, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        if (isGuest) {
            item {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = WitCream,
                    border = BorderStroke(1.dp, WitSand)
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { isSignUp = true },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (isSignUp) WitSage else WitOatmeal,
                                    contentColor = if (isSignUp) WitCream else WitMoss
                                ),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Text("Save & Sign Up", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                            Button(
                                onClick = { isSignUp = false },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (!isSignUp) WitSage else WitOatmeal,
                                    contentColor = if (!isSignUp) WitCream else WitMoss
                                ),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Text("Sign In", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }

                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it },
                            label = { Text("Email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it },
                            label = { Text("Password (min 6 chars)") },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = {
                                if (isSignUp) {
                                    onLinkOrSignUp(email.trim(), password) { err ->
                                        statusMsg = err ?: "Account linked and synced!"
                                    }
                                } else {
                                    onSignIn(email.trim(), password) { err ->
                                        statusMsg = err ?: "Signed in and synced!"
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = WitTerracotta),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Text(
                                if (isSignUp) "Save Guest Session & Sign Up" else "Sign In",
                                fontWeight = FontWeight.Bold
                            )
                        }
                        if (statusMsg != null) {
                            Text(statusMsg!!, fontSize = 12.sp, color = WitSage, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}
