
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":
    "GET, POST, PUT, DELETE, OPTIONS",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return response({ error: "Unauthorized" }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        global: {
          headers: { Authorization: authorization },
        },
      }
    );

    // Verify authenticated user
    const { data: { user }, error: authError } =
      await supabase.auth.getUser(
        authorization.substring(7)
      );

    if (authError || !user) {
      return response({ error: "Invalid session" }, 401);
    }

    // Retrieve user role
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile) {
      return response({ error: "Access denied" }, 403);
    }

    const url = new URL(req.url);
    const id = url.searchParams.get("id");

    // GET - Read assets
    if (req.method === "GET") {
      let query = supabase
        .from("assets")
        .select("*, employees(full_name, department)")
        .order("id");

      if (id) {
        query = query.eq("id", id);
      }

      const { data, error } = await query;

      if (error) {
        return response({ error: "Read failed" }, 400);
      }

      return response(data);
    }

    // Only administrators can modify assets
    if (profile.role !== "admin") {
      return response({ error: "Access denied" }, 403);
    }

    // POST - Create asset
    // PUT - Update asset
    if (req.method === "POST" || req.method === "PUT") {
      const body = await req.json();

      const asset = {
        asset_tag: body.asset_tag,
        serial_number: body.serial_number,
        category: body.category,
        brand: body.brand,
        model: body.model,
        status: body.status || "Available",
        employee_id: body.employee_id || null,
        location: body.location || null,
        purchase_date: body.purchase_date || null,
        notes: body.notes || null,
      };

      const required = [
        asset.asset_tag,
        asset.serial_number,
        asset.category,
        asset.brand,
        asset.model,
      ];

      if (required.some(
        value => typeof value !== "string" || !value.trim()
      )) {
        return response({
          error: "Required fields are missing"
        }, 400);
      }

      if (![
        "Available",
        "Assigned",
        "Maintenance",
        "Damaged"
      ].includes(asset.status)) {
        return response({ error: "Invalid status" }, 400);
      }

      if (req.method === "POST") {
        const { data, error } = await supabase
          .from("assets")
          .insert(asset)
          .select()
          .single();

        if (error) {
          return response({
            error: "Could not create asset"
          }, 400);
        }

        return response(data, 201);
      }

      if (!id || !/^[1-9]\d*$/.test(id)) {
        return response({ error: "Valid ID is required" }, 400);
      }

      const { data, error } = await supabase
        .from("assets")
        .update(asset)
        .eq("id", id)
        .select()
        .maybeSingle();

      if (error) {
        return response({ error: "Update failed" }, 400);
      }

      if (!data) {
        return response({ error: "Asset not found" }, 404);
      }

      return response(data);
    }

    // DELETE - Delete asset
    if (req.method === "DELETE") {
      if (!id || !/^[1-9]\d*$/.test(id)) {
        return response({ error: "Valid ID is required" }, 400);
      }

      const { data, error } = await supabase
        .from("assets")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();

      if (error) {
        return response({ error: "Delete failed" }, 400);
      }

      if (!data) {
        return response({ error: "Asset not found" }, 404);
      }

      return response({
        message: "Asset deleted successfully",
      });
    }

    return response({
      error: "Method not allowed",
    }, 405);

  } catch {
    return response({
      error: "Request could not be processed",
    }, 400);
  }
});
