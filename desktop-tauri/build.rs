fn main() {
    // An export can change without any change to the Rust source.
    println!("cargo:rerun-if-changed=../frontend/out");
    tauri_build::build()
}
