plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.aurora.reservation"
    compileSdk = 35

    signingConfigs {
        create("release") {
            val storeFilePath = (project.findProperty("tecoStoreFile") as String?)
                ?: System.getenv("TECO_KEYSTORE_PATH")
            val storePasswordVal = (project.findProperty("tecoStorePassword") as String?)
                ?: System.getenv("TECO_KEYSTORE_PASS")
            val keyAliasVal = (project.findProperty("tecoKeyAlias") as String?)
                ?: System.getenv("TECO_KEY_ALIAS")
            val keyPasswordVal = (project.findProperty("tecoKeyPassword") as String?)
                ?: System.getenv("TECO_KEY_PASS")

            if (!storeFilePath.isNullOrBlank() &&
                !storePasswordVal.isNullOrBlank() &&
                !keyAliasVal.isNullOrBlank() &&
                !keyPasswordVal.isNullOrBlank() &&
                file(storeFilePath).exists()
            ) {
                storeFile = file(storeFilePath)
                storePassword = storePasswordVal
                keyAlias = keyAliasVal
                keyPassword = keyPasswordVal
            } else {
                val debugCfg = getByName("debug")
                storeFile = debugCfg.storeFile
                storePassword = debugCfg.storePassword
                keyAlias = debugCfg.keyAlias
                keyPassword = debugCfg.keyPassword
            }
        }
    }

    defaultConfig {
        applicationId = "com.aurora.reservation"
        minSdk = 24
        targetSdk = 35
        val propVersionCode = (project.findProperty("tecoVersionCode") as String?)?.toIntOrNull()
            ?: System.getenv("TECO_VERSION_CODE")?.toIntOrNull()
            ?: 11
        val propVersionName = (project.findProperty("tecoVersionName") as String?)?.takeIf { it.isNotBlank() }
            ?: System.getenv("TECO_VERSION_NAME")?.takeIf { it.isNotBlank() }
            ?: "1.10"
        versionCode = propVersionCode
        versionName = propVersionName
        resourceConfigurations += listOf("ko", "en")
        buildConfigField("String", "DEFAULT_UPDATE_GITHUB_REPO", "\"Jump2540/teco\"")
    }

    buildTypes {
        debug {
            isDebuggable = true
            isMinifyEnabled = false
        }
        release {
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }

    packaging {
        resources {
            excludes += listOf(
                "DebugProbesKt.bin",
                "META-INF/AL2.0",
                "META-INF/LGPL2.1"
            )
        }
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
        unitTests.all {
            it.jvmArgs("-Dfile.encoding=UTF-8")
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("com.google.android.material:material:1.11.0")
    implementation("androidx.activity:activity:1.8.0")
    implementation("androidx.webkit:webkit:1.9.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
