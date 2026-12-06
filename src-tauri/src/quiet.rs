                                                                                                                                                                                                       
   
                                                                                                                                                                                                                  



















use serde::Serialize;

                                                             
#[derive(Serialize, Default)]
pub struct QuietState {
                                                                          
    pub quiet: bool,
                                                                                    
                                                                                     
                                       
    pub reasons: Vec<String>,
                                                                                            
                                                                                              
    pub unknown: Vec<String>,
                                                                             
    pub detail: String,
                                                                             
       
                                                                                               
                                                                                               
                                                                                               
                                     
    pub fullscreen_staleness_ms: u64,
}

                                           
   
                                                                                              
                                                                                        
                                                                                                
                                                                                            
                                                                                      
   
                                                                                               
                                                                                            
                                                                                   
                                                                                               
                                              
#[tauri::command]
pub fn quiet_state() -> QuietState {
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_ACCEPTS_NOTIFICATIONS, QUNS_APP, QUNS_BUSY, QUNS_NOT_PRESENT, QUNS_PRESENTATION_MODE,
        QUNS_QUIET_TIME, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    let mut out = QuietState {
        unknown: vec!["call-in-progress".into(), "focus-assist-level".into()],
        fullscreen_staleness_ms: 1800,
        ..Default::default()
    };

    match unsafe { SHQueryUserNotificationState() } {
        Ok(state) => match state {
            QUNS_QUIET_TIME => out.reasons.push("focus-assist".into()),
            QUNS_PRESENTATION_MODE => out.reasons.push("presentation".into()),
            QUNS_RUNNING_D3D_FULL_SCREEN => out.reasons.push("fullscreen-exclusive".into()),
            QUNS_APP => out.reasons.push("store-app-fullscreen".into()),
            QUNS_NOT_PRESENT => out.reasons.push("screen-locked".into()),
                                                                                            
                                                                               
            QUNS_BUSY => out.reasons.push("busy".into()),
            QUNS_ACCEPTS_NOTIFICATIONS => {}
            _ => out.unknown.push("notification-state".into()),
        },
        Err(e) => {
                                                                                               
                                                                                              
                                                                      
            out.unknown.push("notification-state".into());
            out.detail = format!("Windows did not report its notification state: {e}. ");
        }
    }

                                                                                                
                                                                                             
    if crate::cursor::FULLSCREEN.load(std::sync::atomic::Ordering::Relaxed) && !out.reasons.iter().any(|r| r.starts_with("fullscreen")) {
        out.reasons.push("fullscreen-window".into());
    }

    out.quiet = !out.reasons.is_empty();
    out.detail = format!(
        "{}{}",
        out.detail,
        if out.quiet {
            format!("Hold a volunteered announcement: {}.", out.reasons.join(", "))
        } else {
            "Nothing is objecting to speaking.".into()
        }
    );
    out
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                                        
       
                                                                                                
                                                                                            
                                                                    
    #[test]
    fn a_call_in_progress_is_always_unknown_and_never_a_reason() {
        let s = quiet_state();
        assert!(s.unknown.iter().any(|u| u == "call-in-progress"), "we do not determine this and must say so");
        assert!(
            !s.reasons.iter().any(|r| r == "call-in-progress"),
            "an unknown must never be reported as a cause, because suppressing on a guess costs the operator an answer"
        );
        assert_eq!(s.quiet, !s.reasons.is_empty(), "quiet is exactly whether anything objected");
        assert!(!s.detail.is_empty(), "there is always something a person can read");
        assert_eq!(s.fullscreen_staleness_ms, 1800, "the staleness of the fullscreen half is stated, not implied");
    }
}
