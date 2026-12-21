plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    namespace = "com.findmefunchallenge.couple"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.findmefunchallenge.couple"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "SUPABASE_URL", "\"https://iltfoljxwntneonaztxa.supabase.co\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\""+providers.gradleProperty("SUPABASE_ANON_KEY").orElse("sb_publishable_HUs3q3-5wTzh5Em6sb6J7Q_LMj1iIeh").get()+"\"")
        buildConfigField("String", "PLAY_PRODUCT_ID", "\""+providers.gradleProperty("PLAY_PRODUCT_ID").orElse("find_me_six_cycles").get()+"\"")
    }
    buildFeatures { compose = true; buildConfig = true }
    sourceSets["main"].assets.srcDirs("../../assets")
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
kotlin { jvmToolchain(17) }
dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.03.00"))
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.10.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.10.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("com.android.billingclient:billing:9.1.0")
    implementation("com.android.installreferrer:installreferrer:2.2")
    debugImplementation("androidx.compose.ui:ui-tooling")
    testImplementation("junit:junit:4.13.2")
}
