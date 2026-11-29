package com.wit.hybridai.data

import com.google.firebase.Firebase
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.remoteConfig
import com.google.firebase.remoteconfig.remoteConfigSettings
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

class WitRepository {
    val auth: FirebaseAuth = Firebase.auth
    val db: FirebaseFirestore = Firebase.firestore.apply {
        firestoreSettings = FirebaseFirestoreSettings.Builder()
            .setLocalCacheSettings(PersistentCacheSettings.newBuilder().build())
            .build()
    }
    private val rc: FirebaseRemoteConfig = Firebase.remoteConfig.apply {
        setConfigSettingsAsync(
            remoteConfigSettings {
                minimumFetchIntervalInSeconds = 60L
            }
        )
        setDefaultsAsync(
            mapOf(
                "wit_cloud_model" to "gemini-3.8-flash",
                "wit_live_model" to "gemini-3.1-flash-live-preview",
                "wit_enable_search_grounding" to true,
                "wit_confidence_threshold" to 75L
            )
        )
    }

    suspend fun ensureSignedIn(): FirebaseUser {
        auth.currentUser?.let { return it }
        return auth.signInAnonymously().await().user
            ?: error("Failed to initialize Firebase guest session")
    }

    suspend fun linkOrSignUpEmail(email: String, password: String): FirebaseUser {
        val current = auth.currentUser
        if (current != null && current.isAnonymous) {
            val cred = EmailAuthProvider.getCredential(email, password)
            return current.linkWithCredential(cred).await().user ?: current
        }
        return auth.createUserWithEmailAndPassword(email, password).await().user
            ?: error("Failed to create account")
    }

    suspend fun signInEmail(email: String, password: String): FirebaseUser {
        return auth.signInWithEmailAndPassword(email, password).await().user
            ?: error("Sign in failed")
    }

    suspend fun signOutToGuest(): FirebaseUser {
        auth.signOut()
        return ensureSignedIn()
    }

    suspend fun refreshRemoteConfig(): RemoteConfigState {
        runCatching { rc.fetchAndActivate().await() }
        return RemoteConfigState(
            cloudModel = rc.getString("wit_cloud_model").ifBlank { "gemini-3.8-flash" },
            liveModel = rc.getString("wit_live_model").ifBlank { "gemini-3.1-flash-live-preview" },
            enableSearchGrounding = rc.getBoolean("wit_enable_search_grounding"),
            confidenceThreshold = rc.getLong("wit_confidence_threshold").toInt().takeIf { it > 0 } ?: 75
        )
    }

    fun observeFieldLog(uid: String): Flow<List<IdentificationRecord>> = callbackFlow {
        val reg = db.collection("users")
            .document(uid)
            .collection("identifications")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snapshot, _ ->
                if (snapshot != null) {
                    val items = snapshot.documents.mapNotNull { doc ->
                        val data = doc.data ?: return@mapNotNull null
                        val hyps = (data["hypotheses"] as? List<*>)?.mapNotNull { raw ->
                            val m = raw as? Map<*, *> ?: return@mapNotNull null
                            Hypothesis(
                                name = m["name"]?.toString().orEmpty(),
                                confidence = (m["confidence"] as? Number)?.toInt() ?: 0,
                                traits = m["traits"]?.toString().orEmpty(),
                                distinguisher = m["distinguisher"]?.toString().orEmpty()
                            )
                        } ?: emptyList()

                        IdentificationRecord(
                            id = doc.id,
                            uid = data["uid"]?.toString().orEmpty(),
                            lens = data["lens"]?.toString() ?: "quick",
                            imageDataUrl = data["imageDataUrl"]?.toString().orEmpty(),
                            topGuess = data["topGuess"]?.toString().orEmpty(),
                            category = data["category"]?.toString().orEmpty(),
                            confidence = (data["confidence"] as? Number)?.toInt() ?: 0,
                            summary = data["summary"]?.toString().orEmpty(),
                            cautionNote = data["cautionNote"]?.toString().orEmpty(),
                            hypotheses = hyps,
                            clarifyingQuestion = data["clarifyingQuestion"]?.toString().orEmpty(),
                            inferenceSource = data["inferenceSource"]?.toString() ?: "in_cloud",
                            modelUsed = data["modelUsed"]?.toString().orEmpty(),
                            latencyMs = (data["latencyMs"] as? Number)?.toLong() ?: 0L,
                            cloudVerified = data["cloudVerified"] as? Boolean ?: false,
                            needsCloudVerification = data["needsCloudVerification"] as? Boolean ?: false,
                            createdAt = (data["createdAt"] as? Number)?.toLong() ?: 0L,
                            updatedAt = (data["updatedAt"] as? Number)?.toLong() ?: 0L
                        )
                    }
                    trySend(items)
                }
            }
        awaitClose { reg.remove() }
    }

    suspend fun saveRecord(record: IdentificationRecord) {
        val payload = hashMapOf(
            "id" to record.id,
            "uid" to record.uid,
            "lens" to record.lens,
            "imageDataUrl" to record.imageDataUrl,
            "topGuess" to record.topGuess,
            "category" to record.category,
            "confidence" to record.confidence,
            "summary" to record.summary,
            "cautionNote" to record.cautionNote,
            "hypotheses" to record.hypotheses.take(3).map {
                mapOf(
                    "name" to it.name,
                    "confidence" to it.confidence,
                    "traits" to it.traits,
                    "distinguisher" to it.distinguisher
                )
            },
            "clarifyingQuestion" to record.clarifyingQuestion,
            "inferenceSource" to record.inferenceSource,
            "modelUsed" to record.modelUsed,
            "latencyMs" to record.latencyMs,
            "cloudVerified" to record.cloudVerified,
            "needsCloudVerification" to record.needsCloudVerification,
            "voiceTranscript" to emptyList<Map<String, Any>>(),
            "createdAt" to record.createdAt,
            "updatedAt" to record.updatedAt
        )
        db.collection("users")
            .document(record.uid)
            .collection("identifications")
            .document(record.id)
            .set(payload, SetOptions.merge())
            .await()
    }

    suspend fun deleteRecord(uid: String, recordId: String) {
        db.collection("users")
            .document(uid)
            .collection("identifications")
            .document(recordId)
            .delete()
            .await()
    }
}
