import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { User, Trash2, Moon, Shield, Lock } from "lucide-react";
import { Link } from "react-router-dom";

export default function Settings() {
  const { toast } = useToast();
  const { user, logout } = useAuth();
  const [deleting, setDeleting] = useState(false);

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await logout(true);
      toast({
        title: "Account deletion initiated",
        description: "Your account session has been terminated. Contact support to complete deletion.",
      });
    } catch (e) {
      toast({ title: "Deletion failed", description: e.message, variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-3 py-6 sm:px-4 sm:py-8 space-y-5 sm:space-y-6 safe-top">
      <h1 className="text-2xl sm:text-3xl font-heading font-bold tracking-tight">Settings</h1>

      {/* Account details */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <User className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-heading font-semibold">Account Details</h2>
        </div>
        {user ? (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium">{user.full_name || "N/A"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{user.email || "N/A"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Role</span>
              <Badge variant="secondary">{user.role || "user"}</Badge>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Not signed in. Account features available after login.</p>
        )}
      </Card>

      {/* Appearance */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Moon className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-heading font-semibold">Appearance</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Dark mode syncs automatically with your device's system preference.
        </p>
      </Card>

      {/* Security settings link */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-heading font-semibold">Security Settings</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Manage encryption keys, security alerts, and wallet protection preferences.
        </p>
        <Button asChild variant="outline" className="min-h-11 w-full">
          <Link to="/security-settings">
            <Shield className="h-4 w-4 mr-2" /> Open Security Settings
          </Link>
        </Button>
      </Card>

      {/* Danger zone */}
      <Card className="p-5 space-y-3 border-destructive/30">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-destructive" />
          <h2 className="font-heading font-semibold">Danger Zone</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Permanently delete your account and all associated data. This action cannot be undone.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="min-h-11" disabled={!user || deleting}>
              <Trash2 className="h-4 w-4 mr-2" />
              {deleting ? "Deleting..." : "Delete Account"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete account?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete your account and revoke all access. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={handleDeleteAccount}
              >
                Yes, delete my account
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Card>
    </div>
  );
}