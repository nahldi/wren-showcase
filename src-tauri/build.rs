fn main() {
    tauri_build::build();

                                                                                                
                                                                                                 
                                                                                              
                                                                      
    let build = std::fs::read_to_string("BUILD").ok().and_then(|s| s.trim().parse::<u32>().ok()).unwrap_or(0);
    println!("cargo:rerun-if-changed=BUILD");
    println!("cargo:rustc-env=WREN_BUILD={build}");

                                                                     
      
                                                                                                
                                                                                              
                                                                                             
                                                                                               
                                                                                            
                                                                                             
                              
    if let Ok(out_dir) = std::env::var("OUT_DIR") {
        let resource = std::path::Path::new(&out_dir).join("libresource.a");
                                                                                              
                                                                                              
                                                                                               
                                   
        if resource.exists() {
            println!("cargo:rustc-link-arg={}", resource.display());
        } else {
            println!("cargo:warning=no libresource.a in OUT_DIR; test binaries will have no manifest");
        }
    }
}
